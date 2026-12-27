import { errorMessage, getErrorTranslator } from './error-messages';

/**
 * Turns any thrown value into user text in the active locale, for code without hooks (mutation
 * callbacks, class components). Components use `useErrorMessage()`. `fallback` is shown for errors
 * that carry no user text of their own.
 */
export function normalizeError(error: unknown, fallback?: string): string {
  const t = getErrorTranslator();
  // Only before the root layout has mounted, where nothing is shown yet.
  if (!t) return fallback ?? '';
  return errorMessage(error, t, fallback);
}
