import { withSerwist } from '@serwist/turbopack';
import createNextIntlPlugin from 'next-intl/plugin';

import { imageHosts } from './src/shared/config/image-hosts.mjs';

// Locale comes from the proxy header/cookie, not a [locale] segment (ADR-010).
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  // Upgrades come from Dependabot; without this `next dev` adds its own section to AGENTS.md.
  experimental: { agentUpgrade: false },
  turbopack: {},
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: imageHosts(),
  },
  async redirects() {
    // Where the API lets Xendit send customers back to. The address does not name the order.
    return ['success', 'failed'].map((outcome) => ({
      source: `/payment/${outcome}`,
      destination: '/account/orders',
      permanent: false,
    }));
  },
  async headers() {
    return [
      {
        // Baseline security headers for every document and route response. The Content Security
        // Policy needs a nonce per request, so src/proxy.ts sends it.
        source: '/:path*',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), payment=(), usb=(), geolocation=(self)',
          },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          ...(process.env.NODE_ENV === 'production'
            ? [
                {
                  key: 'Strict-Transport-Security',
                  value: 'max-age=63072000; includeSubDomains; preload',
                },
              ]
            : []),
        ],
      },
      {
        source: '/_next/image(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable, stale-while-revalidate=86400',
          },
        ],
      },
      {
        // The images in `public/`. Matching any path would also cache pages such as /products/a.png.
        source: '/:file(apple-touch-icon\\.png|icon-[\\w-]+\\.(?:png|svg))',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable, stale-while-revalidate=86400',
          },
        ],
      },
      {
        // An SVG opened on its own is a document and could run scripts.
        source: '/:file(icon-[\\w-]+\\.svg)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          },
        ],
      },
      {
        // Static assets (fonts, JS, CSS)
        source: '/_next/static/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable, stale-while-revalidate=86400',
          },
        ],
      },
      {
        // Always revalidate the service worker script so clients pick up new
        // deployments immediately (ADR-009). The route handler itself sends
        // `Service-Worker-Allowed: /`.
        source: '/serwist/sw.js',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
        ],
      },
      {
        // API responses may contain credentials, cart state, or other mutable
        // data. Keep them out of browser and shared caches by default.
        source: '/api/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'private, no-store, max-age=0, must-revalidate',
          },
        ],
      },
    ];
  },
};

export default withSerwist(withNextIntl(nextConfig));
