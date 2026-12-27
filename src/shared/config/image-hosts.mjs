/**
 * Hosts product images may come from. One list for `images.remotePatterns` (next.config.mjs) and
 * the `img-src` of the Content Security Policy, so a host is never allowed in only one of them.
 *
 * @typedef {{ protocol: 'http' | 'https', hostname: string, port?: string, pathname: string }} ImageHost
 */

/** @param {string | undefined} raw @returns {ImageHost | null} */
function fromUrl(raw) {
  if (!raw || raw === 'mock') return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return {
      protocol: url.protocol === 'http:' ? 'http' : 'https',
      hostname: url.hostname,
      ...(url.port ? { port: url.port } : {}),
      pathname: '/**',
    };
  } catch {
    return null;
  }
}

/** @returns {ImageHost[]} */
export function imageHosts() {
  // Extra hosts merchants keep their product photos on, e.g. "media.shop.id,cdn.supplier.com".
  const extra = (process.env.NEXT_PUBLIC_IMAGE_HOSTS ?? '')
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean)
    .map((host) => fromUrl(`https://${host}`));
  const configured = [
    fromUrl(process.env.NEXT_PUBLIC_API_URL),
    fromUrl(process.env.NEXT_PUBLIC_CDN_URL),
    ...extra,
  ].filter((host) => host !== null);

  /** @type {ImageHost[]} */
  const local =
    process.env.NODE_ENV === 'production'
      ? []
      : [{ protocol: 'http', hostname: 'localhost', pathname: '/**' }];

  return [
    ...configured,
    { protocol: 'https', hostname: 'images.unsplash.com', pathname: '/**' },
    ...local,
  ];
}

/** The same hosts as CSP sources, e.g. `https://images.unsplash.com`. */
export function imageOrigins() {
  return imageHosts().map(
    ({ protocol, hostname, port }) => `${protocol}://${hostname}${port ? `:${port}` : ''}`,
  );
}
