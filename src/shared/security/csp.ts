import { getApiBaseUrl, getPublicEnv } from '@/shared/config/env';
import { imageOrigins } from '@/shared/config/image-hosts.mjs';

/** Tiles of the address picker and the shipment map (Leaflet). */
const MAP_TILES = 'https://*.tile.openstreetmap.org';

function originOf(raw: string | undefined): string | null {
  try {
    return raw ? new URL(raw).origin : null;
  } catch {
    // A relative URL (the mock API) is covered by 'self'.
    return null;
  }
}

/** Services the browser talks to. The telemetry hosts appear only in builds that use them. */
function connectOrigins(): string[] {
  return [
    originOf(getApiBaseUrl()),
    process.env.NEXT_PUBLIC_POSTHOG_KEY
      ? originOf(process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com')
      : null,
    originOf(process.env.NEXT_PUBLIC_SENTRY_DSN),
  ].filter((origin) => origin !== null);
}

export function createNonce(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
}

/**
 * The Content Security Policy of every document (ADR-012). Scripts run only from this origin or
 * with the request's nonce, which Next.js puts on its own tags. `strict-dynamic` is left out on
 * purpose: it would let a trusted script be tricked into loading one from anywhere.
 *
 * Styles allow inline code because React writes `style` attributes and Radix injects `<style>` tags.
 */
export function contentSecurityPolicy(nonce: string): string {
  const isDevelopment = process.env.NODE_ENV === 'development';
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': [
      "'self'",
      `'nonce-${nonce}'`,
      // React rebuilds server stack traces with eval in development.
      ...(isDevelopment ? ["'unsafe-eval'"] : []),
    ],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', ...new Set(imageOrigins()), MAP_TILES],
    'font-src': ["'self'"],
    // The websocket is hot reloading.
    'connect-src': ["'self'", ...connectOrigins(), ...(isDevelopment ? ['ws:'] : [])],
    'worker-src': ["'self'"],
    'manifest-src': ["'self'"],
    'frame-src': ["'none'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    // Payment pages are opened by navigation, never by posting a form to them.
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  const policy = Object.entries(directives).map(([name, sources]) => [name, ...sources].join(' '));
  if (getPublicEnv().siteUrl.startsWith('https:')) policy.push('upgrade-insecure-requests');
  return policy.join('; ');
}
