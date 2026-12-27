/**
 * A URL from the API that may be used as `href`, `src` or a navigation target: an absolute http(s)
 * URL or a path on this site. Anything else (`javascript:`, `data:`) gives undefined.
 */
export function safeHttpUrl(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const base = typeof window === 'undefined' ? 'https://site.invalid' : window.location.origin;
    const { protocol } = new URL(raw, base);
    return protocol === 'https:' || protocol === 'http:' ? raw : undefined;
  } catch {
    return undefined;
  }
}
