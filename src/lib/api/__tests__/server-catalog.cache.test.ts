import { describe, expect, it } from 'vitest';

import { catalogRevalidate } from '@/lib/api/server-catalog';

describe('catalogRevalidate', () => {
  it.each([
    ['/categories', 300],
    ['/brands', 300],
    ['/products?category=fashion&page=2&limit=12', 30],
    ['/products/kaos-hitam', 30],
    ['/products/kaos-hitam/related', 30],
    ['/products?q=kaos&limit=12', false],
    ['/recommendations/personalized?limit=8', false],
  ])('%s may be reused for %s seconds', (path, seconds) => {
    expect(catalogRevalidate(path)).toBe(seconds);
  });
});
