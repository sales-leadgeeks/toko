import type { MetadataRoute } from 'next';

import { serverApiGet } from '@/lib/api/server';
import type { ApiProductListResponse } from '@/lib/api/types';
import { isIndexableDeployment } from '@/shared/config/env';
import { PUBLIC_PAGES } from '@/shared/seo/pages';
import { abs, localeAlternates, siteUrl } from '@/shared/seo/seo';

/** The API's page size limit. */
const PAGE_SIZE = 100;
/** A sitemap may list 50,000 URLs; this stays well below it. */
const MAX_PAGES = 100;
const REVALIDATE_SECONDS = 60 * 60;

async function fetchProductSlugs(): Promise<string[]> {
  const slugs: string[] = [];
  try {
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const { data, pagination } = await serverApiGet<ApiProductListResponse>(
        `/products?limit=${PAGE_SIZE}&page=${page}`,
        { revalidate: REVALIDATE_SECONDS },
      );
      slugs.push(...data.map(({ slug }) => slug));
      if (data.length === 0 || page * pagination.perPage >= pagination.totalItems) break;
    }
  } catch (error) {
    // A partial sitemap is better than none; the next request tries again.
    console.warn('Failed to fetch products for the sitemap', error);
  }
  return slugs;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isIndexableDeployment()) {
    return [];
  }

  const slugs = await fetchProductSlugs();
  const paths = [
    ...Object.values(PUBLIC_PAGES),
    '/products',
    '/featured-products',
    ...slugs.map((slug) => `/products/${slug}`),
  ];

  return paths.map((path) => {
    const { id, en } = localeAlternates(path);
    return { url: path === '/' ? siteUrl : abs(path), alternates: { languages: { id, en } } };
  });
}
