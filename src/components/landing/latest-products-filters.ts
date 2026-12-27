import type { ProductFilters } from '@/lib/api/types';

/** Shared by the section and the server prefetch of the home page, which must ask for the same. */
export const LATEST_PRODUCTS_FILTERS: ProductFilters = { limit: 8 };
