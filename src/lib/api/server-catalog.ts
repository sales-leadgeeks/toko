import 'server-only';

import { serverApiGet } from './server';
import { createCatalogApi } from './services/catalog';
import type { FlashSaleCampaign } from './services/promotions';

const TAXONOMY_SECONDS = 5 * 60;
const PRODUCTS_SECONDS = 30;

/**
 * How long the server may reuse a public catalog answer; the cache is keyed by
 * URL and tenant header. Prices and stock may be up to `PRODUCTS_SECONDS` old on
 * a page, never in the cart or at checkout, which the API prices itself.
 * Free-text searches are not cached: their number is unlimited.
 */
export function catalogRevalidate(path: string): number | false {
  const [pathname, query = ''] = path.split('?');
  if (new URLSearchParams(query).has('q')) return false;
  if (pathname === '/categories' || pathname === '/brands') return TAXONOMY_SECONDS;
  return pathname.startsWith('/products') ? PRODUCTS_SECONDS : false;
}

/**
 * The browser `catalogApi` over the server transport. Server prefetches go
 * through the same functions (and mappers) as the client hooks, so hydrated
 * React Query data has exactly the shape the hooks would have fetched.
 */
export const serverCatalogApi = createCatalogApi((path) =>
  serverApiGet(path, { revalidate: catalogRevalidate(path) }),
);

/** `promotionsApi.listFlashSales` over the server transport. */
export async function serverFlashSales(): Promise<FlashSaleCampaign[]> {
  const { data } = await serverApiGet<{ data: FlashSaleCampaign[] | null }>('/flash-sales', {
    revalidate: PRODUCTS_SECONDS,
  });
  return data ?? [];
}
