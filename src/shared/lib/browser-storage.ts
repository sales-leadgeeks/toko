type Kind = 'localStorage' | 'sessionStorage';

function attempt<T>(kind: Kind, action: (storage: Storage) => T): T | null {
  if (typeof window === 'undefined') return null;
  try {
    return action(window[kind]);
  } catch {
    // Denied by the browser's settings, or full.
    return null;
  }
}

/** Web storage that never throws: what cannot be stored is simply forgotten. */
const safeStorage = (kind: Kind) => ({
  get: (key: string) => attempt(kind, (storage) => storage.getItem(key)),
  set: (key: string, value: string) => {
    attempt(kind, (storage) => storage.setItem(key, value));
  },
  remove: (key: string) => {
    attempt(kind, (storage) => storage.removeItem(key));
  },
});

export const localStore = safeStorage('localStorage');
export const sessionStore = safeStorage('sessionStorage');
