/**
 * Tells the server that this browser has a session, so the first render fits. It holds no identity
 * and grants nothing: the API checks the access token on every request.
 */
export const SIGNED_IN_COOKIE = 'toko-signed-in';

const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export function writeSignedInCookie(signedIn: boolean) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${SIGNED_IN_COOKIE}=1; Path=/; SameSite=Lax; Max-Age=${signedIn ? MAX_AGE_SECONDS : 0}${secure}`;
}
