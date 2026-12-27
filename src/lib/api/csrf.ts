import { executeFetch, REQUEST_TIMEOUT_MS, setTenantHeader, startDeadline } from './transport';

/**
 * Double-submit CSRF: the API sets a readable cookie on safe requests and compares it with the
 * header on writes that carry no bearer token.
 */
export const CSRF_COOKIE_NAME = 'X-CSRF-Token';
export const CSRF_HEADER_NAME = 'X-CSRF-Token';

export function getCsrfTokenFromCookie(): string | null {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${encodeURIComponent(CSRF_COOKIE_NAME)}=([^;]*)`),
  );
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    // A value the API never writes; treat it as missing so a fresh one is requested.
    return null;
  }
}

let csrfBootstrapPromise: Promise<string | null> | null = null;

/**
 * Ensures a valid CSRF token is available in document.cookie.
 * If missing (or forceRefresh is true), performs ONE explicit safe GET
 * using credentials: "include" to an existing confirmed endpoint (/categories)
 * to allow the backend CSRF middleware to set the X-CSRF-Token cookie.
 * Concurrent callers share the same in-flight bootstrap promise.
 */
export async function ensureCsrfToken(forceRefresh = false): Promise<string | null> {
  if (!forceRefresh) {
    const existing = getCsrfTokenFromCookie();
    if (existing) return existing;
  }

  csrfBootstrapPromise ??= (async () => {
    const deadline = startDeadline(REQUEST_TIMEOUT_MS.read);
    try {
      const headers = new Headers();
      setTenantHeader(headers);
      const response = await executeFetch('/categories', { method: 'GET', headers }, deadline);
      // An unread body would keep the connection open.
      await response.text();
    } catch (err) {
      console.warn('[ApiClient] Failed to bootstrap CSRF cookie:', err);
    } finally {
      deadline.clear();
      csrfBootstrapPromise = null;
    }
    return getCsrfTokenFromCookie();
  })();

  return csrfBootstrapPromise;
}

export async function isCsrfError(response: Response): Promise<boolean> {
  if (response.status !== 403) return false;
  try {
    return /csrf/i.test(await response.clone().text());
  } catch {
    return false;
  }
}
