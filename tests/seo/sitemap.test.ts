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

  it('lists every product and leaves private pages out', async () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com';
    vi.resetModules();
    const requested: string[] = [];
    vi.doMock('@/lib/api/server', () => ({
      serverApiGet: async (path: string) => {
        requested.push(path);
        const page = Number(new URLSearchParams(path.split('?')[1]).get('page'));
        const size = page === 3 ? 5 : 100;
        return {
          data: Array.from({ length: size }, (_, index) => ({ slug: `produk-${page}-${index}` })),
          pagination: { page, perPage: 100, totalItems: 205 },
        };
      },
    }));

    const sitemap = (await import('@/app/sitemap')).default;
    const urls = (await sitemap()).map(({ url }) => url);
    vi.doUnmock('@/lib/api/server');

    expect(requested).toHaveLength(3);
    expect(urls.filter((url) => url.includes('/products/'))).toHaveLength(205);
    expect(urls).toContain('https://example.com/vouchers');
    expect(urls.some((url) => /account|checkout|login|admin/.test(url))).toBe(false);
    expect(new Set(urls).size).toBe(urls.length);
  });
});
