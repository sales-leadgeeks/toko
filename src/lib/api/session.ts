import { CSRF_HEADER_NAME, getCsrfTokenFromCookie } from './csrf';
import { writeSignedInCookie } from './session-cookie';
import {
  createResponseError,
  executeFetch,
  REQUEST_TIMEOUT_MS,
  setTenantHeader,
  startDeadline,
} from './transport';

import { withBrowserLock } from '@/shared/lib/browser-lock';
import { localStore } from '@/shared/lib/browser-storage';

/**
 * The browser session: the access token (localStorage, ADR-011), its refresh, and the events other
 * tabs and the UI react to. The refresh token itself is an http-only cookie this code never sees.
 */
const TOKEN_KEY = 'accessToken';
/** Written with the reason when a session ends, so other tabs know why the token went away. */
const SESSION_END_KEY = 'toko:session-ended';
const REFRESH_LOCK = 'toko-token-refresh';
/** Holds the start of a refresh until its answer was read. Left behind when the page was closed. */
const REFRESH_STARTED_KEY = 'toko:refresh-started';
const REFRESH_ANSWER_MS = 10_000;
const LATE_COOKIE_MS = 500;

export type SessionEvent =
  /** The refresh token is no longer valid; the user has to sign in again. */
  | 'expired'
  /** The user signed out, here or in another tab. */
  | 'signed-out'
  /** Another tab signed in as somebody else. */
  | 'switched'
  /** Another tab signed in again as the same user. */
  | 'renewed';

/** Fallback for browsers that deny localStorage: the session then lasts until the page unloads. */
let memoryToken: string | null = null;

/**
 * The user this tab works for. It outlives an expired token, so that somebody else signing in from
 * another tab is noticed, and is forgotten on a sign-out.
 */
let tabUser: string | undefined;

function readStorage(): string | null | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return undefined;
  }
}

export function setAccessToken(token: string | null) {
  memoryToken = token;
  tabUser = tokenSubject(token) ?? tabUser;
  if (typeof window === 'undefined') return;
  writeSignedInCookie(token !== null);
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage denied or full: the in-memory copy still serves this page.
  }
}

/** Storage first, so a token another tab refreshed is used at once. */
export function getAccessToken(): string | null {
  const stored = readStorage();
  return stored === undefined ? memoryToken : stored;
}

/** The `sub` claim (user id) of a JWT, unverified; undefined for anything else. */
function tokenSubject(token: string | null): string | undefined {
  const payload = token?.split('.')[1];
  if (!payload) return undefined;
  try {
    const claims: unknown = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    const subject = (claims as { sub?: unknown } | null)?.sub;
    return typeof subject === 'string' ? subject : undefined;
  } catch {
    return undefined;
  }
}

function isOtherUser(a: string | null, b: string | null): boolean {
  const [first, second] = [tokenSubject(a), tokenSubject(b)];
  return first !== undefined && second !== undefined && first !== second;
}

const listeners = new Set<(event: SessionEvent) => void>();

function emit(event: SessionEvent) {
  listeners.forEach((listener) => listener(event));
}

function onStorage(event: StorageEvent) {
  if (event.key === SESSION_END_KEY && event.newValue) {
    const reason = event.newValue.startsWith('expired') ? 'expired' : 'signed-out';
    if (reason === 'signed-out') tabUser = undefined;
    emit(reason);
  } else if (event.key === TOKEN_KEY && event.newValue) {
    const user = tokenSubject(event.newValue);
    const isSwitch = tabUser !== undefined && user !== undefined && user !== tabUser;
    memoryToken = event.newValue;
    tabUser = user ?? tabUser;
    if (isSwitch) emit('switched');
    else if (!event.oldValue) emit('renewed');
  }
}

/** Subscribes to session changes made here or in another tab. */
export function onSessionEvent(listener: (event: SessionEvent) => void): () => void {
  if (listeners.size === 0) {
    memoryToken = getAccessToken();
    tabUser = tokenSubject(memoryToken) ?? tabUser;
    window.addEventListener('storage', onStorage);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

/** Drops the token and tells the other tabs. Local state is cleared by the event's listeners. */
export function endSession(reason: 'expired' | 'signed-out') {
  try {
    window.localStorage.setItem(SESSION_END_KEY, `${reason}:${Date.now()}`);
  } catch {
    // Storage denied: there are no other tabs sharing this session.
  }
  setAccessToken(null);
  if (reason === 'signed-out') tabUser = undefined;
  emit(reason);
}

let refreshInFlight: Promise<string | null> | null = null;

/**
 * Exchanges the refresh cookie for a new access token. `staleToken` is the token that was refused.
 *
 * The API rotates the refresh token on every call, so a second concurrent call would be refused and
 * end a healthy session. Callers in this tab share one request, tabs take turns through the Web
 * Locks API, and whoever comes second picks up the stored result instead of asking again.
 *
 * Resolves with null after a definite refusal (the session has ended); rejects when the outcome is
 * unknown (offline, timeout, 5xx), which keeps the session.
 */
export function refreshAccessToken(staleToken: string | null): Promise<string | null> {
  refreshInFlight ??= withBrowserLock(REFRESH_LOCK, () => performRefresh(staleToken)).finally(
    () => {
      refreshInFlight = null;
    },
  );
  return refreshInFlight;
}

/** The stored token when it is newer than the refused one, null when it belongs to somebody else. */
function adoptStoredToken(staleToken: string | null): string | null | undefined {
  const stored = getAccessToken();
  if (!stored || stored === staleToken) return undefined;
  if (isOtherUser(staleToken, stored)) {
    emit('switched');
    return null;
  }
  return stored;
}

async function performRefresh(staleToken: string | null): Promise<string | null> {
  const adopted = adoptStoredToken(staleToken);
  if (adopted !== undefined) return adopted;
  // Signed out while the refused request was in flight: do not bring the session back.
  if (staleToken && !getAccessToken()) return null;

  const deadline = startDeadline(REQUEST_TIMEOUT_MS.read);
  const wasInterrupted =
    Date.now() - Number(localStore.get(REFRESH_STARTED_KEY) ?? 0) < REFRESH_ANSWER_MS;
  localStore.set(REFRESH_STARTED_KEY, String(Date.now()));
  try {
    const headers = new Headers();
    setTenantHeader(headers);
    const csrf = getCsrfTokenFromCookie();
    if (csrf) headers.set(CSRF_HEADER_NAME, csrf);
    // The API skips the CSRF comparison for bearer requests, so an expired CSRF cookie (or one on
    // the API's own domain, unreadable here) cannot end the session.
    if (staleToken) headers.set('Authorization', `Bearer ${staleToken}`);

    // `keepalive`: when the page is left meanwhile, the browser still stores the new refresh cookie.
    const request = () =>
      executeFetch('/auth/refresh', { method: 'POST', headers, keepalive: true }, deadline);
    let response = await request();
    if (response.status === 401 && wasInterrupted) {
      // The page before this one was left during a refresh, whose cookie can be about to arrive.
      await new Promise((resolve) => setTimeout(resolve, LATE_COOKIE_MS));
      response = await request();
    }
    if (response.status === 401) {
      // Without Web Locks another tab may have rotated the token in the meantime.
      const late = adoptStoredToken(staleToken);
      if (late !== undefined) return late;
      endSession('expired');
      return null;
    }
    if (!response.ok) throw await createResponseError(response);

    const token = readRefreshedToken(await response.json());
    if (!token) throw new Error('The refresh response carries no access token');
    // Signed out while refreshing.
    if (staleToken && !getAccessToken()) return null;
    if (isOtherUser(staleToken, token)) {
      setAccessToken(token);
      emit('switched');
      return null;
    }
    setAccessToken(token);
    return token;
  } catch (error) {
    throw deadline.toError(error);
  } finally {
    localStore.remove(REFRESH_STARTED_KEY);
    deadline.clear();
  }
}

/** The API answers `{ accessToken }` without the usual `data` envelope; accept both. */
function readRefreshedToken(body: unknown): string | null {
  const record = body as { accessToken?: unknown; data?: { accessToken?: unknown } } | null;
  const token = record?.accessToken ?? record?.data?.accessToken;
  return typeof token === 'string' && token ? token : null;
}
