import { describe, expect, it, vi, afterEach } from 'vitest';

const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
const originalApiUrl = process.env.NEXT_PUBLIC_API_URL;

afterEach(() => {
  process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
  process.env.NEXT_PUBLIC_API_URL = originalApiUrl;
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('sitemap generator', () => {
  it('includes homepage and products listing with absolute URLs', async () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    process.env.NEXT_PUBLIC_API_URL = 'mock';

    vi.resetModules();
    const sitemap = (await import('@/app/sitemap')).default;
    const entries = await sitemap();

    expect(entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ url: 'https://example.com' }),
        expect.objectContaining({ url: 'https://example.com/products' }),
        expect.objectContaining({ url: 'https://example.com/faq' }),
        expect.objectContaining({ url: 'https://example.com/contact' }),
        expect.objectContaining({ url: 'https://example.com/about' }),
      ]),
    );
    entries.forEach((entry) => {
      expect(entry.url.startsWith('https://example.com')).toBe(true);
    });
  });

  it('lists every product, not only the first page', async () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    process.env.NEXT_PUBLIC_API_URL = 'mock';
    vi.resetModules();
    const total = 230;
    vi.doMock('@/lib/api/server', () => ({
      serverApiGet: async (path: string) => {
        const params = new URL(path, 'https://api.test').searchParams;
        const page = Number(params.get('page'));
        const limit = Number(params.get('limit'));
        const start = (page - 1) * limit;
        return {
          data: Array.from({ length: Math.max(0, Math.min(limit, total - start)) }, (_, i) => ({
            slug: `product-${start + i}`,
          })),
          pagination: { page, perPage: limit, totalItems: total },
        };
      },
    }));

    const sitemap = (await import('@/app/sitemap')).default;
    const urls = (await sitemap()).map((entry) => entry.url);

    expect(urls.filter((url) => url.includes('/products/product-'))).toHaveLength(total);
    vi.doUnmock('@/lib/api/server');
  });
});
