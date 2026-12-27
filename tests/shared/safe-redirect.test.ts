import { describe, expect, it } from 'vitest';

import { localizedPath } from '@/i18n/config';
import { safeRedirectPath } from '@/shared/lib/safe-redirect';

describe('safeRedirectPath', () => {
  it.each(['/checkout', '/products/x?y=1#z', '/en/account/orders', '/a//b'])('allows %s', (path) =>
    expect(safeRedirectPath(path)).toBe(path),
  );

  it.each([
    'https://evil.example/x',
    '//evil.example',
    '/\\evil.example',
    '/.//evil.example',
    '/a/..//evil.example',
    '/%0d%0a/../..//evil.example',
    '/\t/evil.example',
    'javascript:alert(1)',
    'checkout',
    '/login',
    '/register?x=1',
    '/en/login',
    '',
    null,
  ])('refuses %j', (path) => expect(safeRedirectPath(path)).toBe('/'));
});

describe('localizedPath', () => {
  it.each([
    ['id', '//evil.example', '/evil.example'],
    ['id', '/en//evil.example', '/evil.example'],
    ['en', '//evil.example', '/en/evil.example'],
    ['en', '/products', '/en/products'],
    ['id', '/en', '/'],
  ] as const)('%s %s stays on this site', (locale, path, expected) => {
    expect(localizedPath(locale, path)).toBe(expected);
  });
});
