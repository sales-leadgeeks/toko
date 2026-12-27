/**
 * What a signed-out browser may keep: choices about this device, not about a person. Everything
 * else in web storage is removed on sign-out, so a key added later is private by default.
 */
const DEVICE_KEYS = new Set([
  // Owned by src/lib/api/session.ts, which removes it when a session ends.
  'accessToken',
  'theme',
  'contrastMode',
  'toko-cookie-preferences',
  'toko-cookie-consent',
  'push-banner-dismissed',
  'toko:session-ended',
  'toko:logout-pending',
]);

function storageOf(kind: 'localStorage' | 'sessionStorage'): Storage | null {
  try {
    return window[kind];
  } catch {
    return null;
  }
}

/** Removes the previous user's data (drafts, addresses, history, ids) from this browser. */
export function clearPersonalStorage() {
  const local = storageOf('localStorage');
  if (local) {
    for (const key of Object.keys(local)) {
      if (!DEVICE_KEYS.has(key)) local.removeItem(key);
    }
  }
  clearTabStorage();
}

const LAST_USER_KEY = 'toko:last-user';
const LOGOUT_PENDING_KEY = 'toko:logout-pending';

/**
 * Records who uses this browser. Returns true when the previous session (which may have expired
 * without a sign-out) belonged to somebody else, whose data must then be cleared.
 */
export function rememberUser(userId: string): boolean {
  const local = storageOf('localStorage');
  const previous = local?.getItem(LAST_USER_KEY);
  try {
    local?.setItem(LAST_USER_KEY, userId);
  } catch {
    // Storage full or denied: nothing personal was stored either.
  }
  return Boolean(previous) && previous !== userId;
}

/** A sign-out the API did not confirm (offline); its refresh token must still be revoked. */
export const pendingLogout = {
  isSet: () => storageOf('localStorage')?.getItem(LOGOUT_PENDING_KEY) === '1',
  set: () => {
    try {
      storageOf('localStorage')?.setItem(LOGOUT_PENDING_KEY, '1');
    } catch {
      // Best effort: the refresh token expires on its own.
    }
  },
  clear: () => storageOf('localStorage')?.removeItem(LOGOUT_PENDING_KEY),
};

/** Forgets what only this tab stored, such as checkout drafts with a name and an address. */
export function clearTabStorage() {
  storageOf('sessionStorage')?.clear();
}
