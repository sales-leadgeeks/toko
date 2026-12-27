import { useSyncExternalStore } from 'react';

/**
 * What the visitor allowed (docs/contracts/privacy.md). Two answers exist: the one given in this
 * browser (cookie banner) and, for a signed-in user, the one saved with the account. The stricter
 * one wins, and until both are known nothing optional runs.
 */
export type ConsentCategory = 'analytics' | 'personalization';
export type ConsentChoices = Record<ConsentCategory, boolean>;

/**
 * `pending`: this browser agreed and the account's answer is still being read. Callers may hold
 * work back for a moment, but nothing may be sent.
 */
export type ConsentStatus = 'granted' | 'pending' | 'refused';

const CHOICES_KEY = 'toko-cookie-preferences';
const DECIDED_KEY = 'toko-cookie-consent';
/** Carries a changed account answer to the other tabs; it is removed again at once. */
const ACCOUNT_CHANGE_KEY = 'toko:account-consent';

const NOTHING: ConsentChoices = { analytics: false, personalization: false };

interface ConsentState {
  /** The banner has been answered in this browser; undefined while rendering on the server. */
  decided: boolean | undefined;
  choices: ConsentChoices;
  /** `null`: signed out, no account to ask. `undefined`: not known (yet). */
  account: ConsentChoices | null | undefined;
}

const SERVER_STATE: ConsentState = { decided: undefined, choices: NOTHING, account: undefined };

let state: ConsentState | null = null;
const listeners = new Set<() => void>();

function toChoices(value: unknown): ConsentChoices {
  const choices = (value ?? {}) as Partial<Record<ConsentCategory, unknown>>;
  return {
    analytics: choices.analytics === true,
    personalization: choices.personalization === true,
  };
}

function readChoices(): Pick<ConsentState, 'decided' | 'choices'> {
  try {
    if (!window.localStorage.getItem(DECIDED_KEY)) return { decided: false, choices: NOTHING };
    const stored: unknown = JSON.parse(window.localStorage.getItem(CHOICES_KEY) ?? '{}');
    return { decided: true, choices: toChoices(stored) };
  } catch {
    return { decided: false, choices: NOTHING };
  }
}

function getState(): ConsentState {
  if (typeof window === 'undefined') return SERVER_STATE;
  state ??= { ...readChoices(), account: undefined };
  return state;
}

function update(change: Partial<ConsentState>) {
  state = { ...getState(), ...change };
  listeners.forEach((listener) => listener());
}

function onStorage(event: StorageEvent) {
  // `key` is null when the storage was cleared. A choice made in another tab counts here at once.
  if (event.key === null || event.key === DECIDED_KEY || event.key === CHOICES_KEY) {
    update(readChoices());
  } else if (event.key === ACCOUNT_CHANGE_KEY && event.newValue && getState().account !== null) {
    try {
      update({ account: toChoices(JSON.parse(event.newValue)) });
    } catch {
      // Not written by us.
    }
  }
}

export function subscribeToConsent(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

export function saveConsentChoices(choices: ConsentChoices) {
  try {
    window.localStorage.setItem(CHOICES_KEY, JSON.stringify(choices));
    window.localStorage.setItem(DECIDED_KEY, 'true');
  } catch {
    // Storage denied: the answer holds until the page is reloaded.
  }
  update({ decided: true, choices });
}

/** The account's answer; `null` for a signed-out visitor, `undefined` while it is unknown. */
export function setAccountConsent(account: ConsentState['account']) {
  update({ account });
}

/** The user just changed the account's answer: it counts here and in every other open tab. */
export function changeAccountConsent(account: ConsentChoices) {
  update({ account });
  try {
    window.localStorage.setItem(ACCOUNT_CHANGE_KEY, JSON.stringify(account));
    window.localStorage.removeItem(ACCOUNT_CHANGE_KEY);
  } catch {
    // Storage denied: other tabs read the answer when they are reloaded.
  }
}

export function consentStatus(category: ConsentCategory): ConsentStatus {
  const { decided, choices, account } = getState();
  if (!decided || !choices[category]) return 'refused';
  if (account === undefined) return 'pending';
  return account === null || account[category] ? 'granted' : 'refused';
}

const getServerState = () => SERVER_STATE;

/** The banner's own state. */
export function useConsentState(): ConsentState {
  return useSyncExternalStore(subscribeToConsent, getState, getServerState);
}

/** Whether `category` may run now: allowed in this browser and, when signed in, by the account. */
export function useConsent(category: ConsentCategory): boolean {
  return useSyncExternalStore(
    subscribeToConsent,
    () => consentStatus(category) === 'granted',
    () => false,
  );
}

let openPreferences: (() => void) | null = null;

/** The banner registers how to open its dialog, so other pages can offer a link to it. */
export function registerConsentDialog(open: (() => void) | null) {
  openPreferences = open;
}

export function openConsentDialog() {
  openPreferences?.();
}

export function __resetConsentForTests() {
  state = null;
}
