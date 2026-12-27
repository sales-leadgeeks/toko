export interface SearchFacet {
  name: string;
  label: string;
  type: 'category' | 'brand' | 'price' | 'rating' | 'attribute' | 'boolean';
  values: SearchFacetValue[];
  multiSelect?: boolean;
}

export interface SearchFacetValue {
  value: string;
  label: string;
  count: number;
  selected?: boolean;
}

export interface SearchFilters {
  query?: string;
  categories?: string[];
  brands?: string[];
  priceRange?: [number, number];
  rating?: number | null;
  inStockOnly?: boolean;
  discountOnly?: boolean;
  sortBy?: SortOption;
  page?: number;
  pageSize?: number;
  attributes?: Record<string, string[]>;
}

export type SortOption =
  | 'relevance'
  | 'name-asc'
  | 'name-desc'
  | 'price-asc'
  | 'price-desc'
  | 'newest'
  | 'oldest'
  | 'rating'
  | 'popularity'
  | 'discount';

export interface SavedSearch {
  id: string;
  name: string;
  filters: SearchFilters;
  createdAt: string;
  lastUsedAt?: string;
  alertEnabled?: boolean;
}

/** Keys under `catalog.sort.options` in the message catalogs. */
export type SortLabelKey =
  | 'relevance'
  | 'nameAsc'
  | 'nameDesc'
  | 'priceAsc'
  | 'priceDesc'
  | 'newest'
  | 'oldest'
  | 'rating'
  | 'popularity'
  | 'discount';

/**
 * Sort choices offered by the product search UI: only orders the product API
 * supports (`relevance` is its default: best match with a query, otherwise
 * newest first). Other `SortOption` values remain valid in saved searches.
 */
export const SORT_OPTIONS: Array<{ value: SortOption; labelKey: SortLabelKey }> = [
  { value: 'relevance', labelKey: 'relevance' },
  { value: 'popularity', labelKey: 'popularity' },
  { value: 'rating', labelKey: 'rating' },
  { value: 'price-asc', labelKey: 'priceAsc' },
  { value: 'price-desc', labelKey: 'priceDesc' },
  { value: 'name-asc', labelKey: 'nameAsc' },
  { value: 'name-desc', labelKey: 'nameDesc' },
];

export const DEFAULT_SEARCH_FILTERS: SearchFilters = {
  categories: [],
  brands: [],
  priceRange: [0, 10000000],
  rating: null,
  inStockOnly: false,
  discountOnly: false,
  sortBy: 'relevance',
  page: 1,
  pageSize: 12,
  attributes: {},
};
