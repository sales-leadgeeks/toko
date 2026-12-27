import type { MetadataRoute } from 'next';
import { z } from 'zod';

import { apiArraySchema } from '@/lib/api/schemas';
import { serverApiGet } from '@/lib/api/server';
import { isIndexableDeployment } from '@/shared/config/env';
import { abs, localeAlternates, siteUrl } from '@/shared/seo/seo';

/** The most products the API lists per page, and a limit in case it never reports the end. */
const PAGE_SIZE = 100;
const MAX_PAGES = 100;

const productPageSchema = z.object({
  data: apiArraySchema(z.object({ slug: z.string() })),
  pagination: z.object({ totalItems: z.number() }).optional(),
});

async function fetchProductSlugs() {
  const slugs: string[] = [];
  try {
    for (let page = 1; page <= MAX_PAGES; page++) {
      // serverApiGet answers from the in-process mock in mock mode (seeded slugs).
      const response = productPageSchema.parse(
        await serverApiGet<unknown>(`/products?page=${page}&limit=${PAGE_SIZE}`),
      );
      slugs.push(...response.data.map((product) => product.slug));
      const total = response.pagination?.totalItems ?? slugs.length;
      if (response.data.length === 0 || slugs.length >= total) break;
    }
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('Failed to fetch products for sitemap', error);
    }
  }
  return [...new Set(slugs)];
}

/** Public pages without dynamic content. */
const STATIC_PATHS = [
  '/products',
  '/featured-products',
  '/flash-sales',
  '/vouchers',
  '/faq',
  '/contact',
  '/about',
  '/shipping',
  '/terms',
  '/privacy',
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isIndexableDeployment()) {
    return [];
  }

  const slugs = await fetchProductSlugs();
  const lastModified = new Date();

  const withAlternates = (path: string, url: string) => {
    const { id, en } = localeAlternates(path);
    return { url, lastModified, alternates: { languages: { id, en } } };
  };

  const entries: MetadataRoute.Sitemap = [
    withAlternates('/', siteUrl),
    ...STATIC_PATHS.map((path) => withAlternates(path, abs(path))),
    ...slugs.map((slug) => withAlternates(`/products/${slug}`, abs(`/products/${slug}`))),
  ];

  return entries;
}
