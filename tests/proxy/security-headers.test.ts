// @vitest-environment node
import { readdirSync } from 'node:fs';

import type { NextConfig } from 'next';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

// @ts-expect-error -- plain JavaScript without types
import untypedConfig from '../../next.config.mjs';

import { config, proxy } from '@/proxy';

const CSP = 'Content-Security-Policy';

function policyOf(path = '/') {
  const response = proxy(new NextRequest(new URL(path, 'http://localhost:3000')));
  const policy = response.headers.get(CSP) ?? '';
  const directives = Object.fromEntries(
    policy.split('; ').map((directive) => {
      const [name, ...sources] = directive.split(' ');
      return [name, sources];
    }),
  );
  return { response, policy, directives };
}

describe('Content Security Policy', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('runs only our own scripts, with a new nonce on every request', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const first = policyOf('/en/products');
    const second = policyOf('/products');

    expect(first.directives['script-src']).toEqual([
      "'self'",
      expect.stringMatching(/^'nonce-[\w+/]{22}=='$/),
    ]);
    expect(second.directives['script-src'][1]).not.toBe(first.directives['script-src'][1]);
    expect(first.directives).toMatchObject({
      'object-src': ["'none'"],
      'base-uri': ["'self'"],
      'form-action': ["'self'"],
      'frame-ancestors': ["'none'"],
      'frame-src': ["'none'"],
    });
  });

  it('hands the page the same policy, so Next.js can put the nonce on its scripts', () => {
    const { response, policy, directives } = policyOf();
    expect(response.headers.get('x-middleware-request-content-security-policy')).toBe(policy);
    expect(directives['script-src']).toContain(
      `'nonce-${response.headers.get('x-middleware-request-x-nonce')}'`,
    );
  });

  it('ignores a policy or nonce sent by the client', () => {
    const request = new NextRequest('http://localhost:3000/', {
      headers: { [CSP]: "script-src 'nonce-mine'", 'x-nonce': 'mine' },
    });
    const response = proxy(request);
    expect(response.headers.get('x-middleware-request-content-security-policy')).not.toContain(
      'mine',
    );
    expect(response.headers.get('x-middleware-request-x-nonce')).not.toBe('mine');
  });

  it('names the configured hosts and nothing else', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.shop.id/api/v1');
    vi.stubEnv('NEXT_PUBLIC_API_MOCKING', 'false');
    vi.stubEnv('NEXT_PUBLIC_CDN_URL', 'https://cdn.shop.id/media');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://shop.id');
    const { directives, policy } = policyOf();

    expect(directives['connect-src']).toEqual(["'self'", 'https://api.shop.id']);
    expect(directives['img-src']).toEqual([
      "'self'",
      'data:',
      'blob:',
      'https://api.shop.id',
      'https://cdn.shop.id',
      'https://images.unsplash.com',
      'https://*.tile.openstreetmap.org',
    ]);
    expect(policy).toMatch(/upgrade-insecure-requests$/);
  });

  it('adds the telemetry hosts only when they are configured', () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'key');
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_HOST', 'https://eu.i.posthog.com');
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://key@o1.ingest.sentry.io/2');
    expect(policyOf().directives['connect-src']).toEqual(
      expect.arrayContaining(['https://eu.i.posthog.com', 'https://o1.ingest.sentry.io']),
    );
  });

  it.each<[string, boolean]>([
    ['/', true],
    ['/en/products/kopi-1.5kg', true],
    ['/apis', true],
    ['/api/health', false],
    ['/_next/static/chunks/a.js', false],
    ['/icon-192.svg', false],
    ['/serwist/sw.js', false],
    ['/robots.txt', false],
    ['/sitemap.xml', false],
    // Every other path is answered by a page, whatever it looks like.
    ['/products/vue.js', true],
    ['/en/products/a.png', true],
    ['/missing.json', true],
    ['/serwist/missing.js', true],
    ...readdirSync('public').map((file): [string, boolean] => [`/${file}`, false]),
  ])('covers %s: %s', (url, expected) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(expected);
  });
});

describe('static security headers', () => {
  it('cache files, never a page whose address looks like one', async () => {
    const rules = await (untypedConfig as NextConfig).headers!();
    const keysFor = (path: string) =>
      rules
        .filter(({ source }) => getPathMatch(source)(path))
        .flatMap(({ headers }) => headers.map(({ key }) => key));

    expect(keysFor('/icon-512.png')).toContain('Cache-Control');
    expect(keysFor('/icon-192.svg')).toEqual(
      expect.arrayContaining(['Cache-Control', 'Content-Security-Policy']),
    );
    for (const page of ['/products/a.png', '/en/products/a.svg']) {
      expect(keysFor(page)).not.toContain('Cache-Control');
      expect(keysFor(page)).not.toContain('Content-Security-Policy');
    }
  });

  it('apply to every response', async () => {
    const nextConfig = untypedConfig as NextConfig;
    const rules = await nextConfig.headers!();
    const base = Object.fromEntries(
      rules
        .find((rule) => rule.source === '/:path*')!
        .headers.map(({ key, value }) => [key, value]),
    );
    expect(base).toMatchObject({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Permissions-Policy': expect.stringContaining('camera=()'),
    });
  });
});
