import { z, type ZodType } from 'zod';

import type { SavedSearch, SearchFacet, SearchFilters } from './types';

import { apiClient } from '@/lib/api/apiClient';
import { catalogApi } from '@/lib/api/services/catalog';
import type { Brand, Category } from '@/lib/api/types';

type CatalogFacetItem = Pick<Category | Brand, 'name' | 'slug'>;

/**
 * The catalog endpoints expose taxonomy, not product counts. Keep the
 * SearchFacet shape for the existing filter UI and use zero as the
 * unavailable-count sentinel; the UI omits that count instead of displaying
 * misleading values.
 */
function createCatalogFacet(
  name: 'categories' | 'brands',
  label: string,
  type: 'category' | 'brand',
  items: readonly CatalogFacetItem[],
  selectedValues: readonly string[],
): SearchFacet {
  const selected = new Set(selectedValues.map((value) => value.toLowerCase()));

  return {
    name,
    label,
    type,
    multiSelect: true,
    values: items.map((item) => ({
      value: item.slug,
      label: item.name,
      count: 0,
      selected: selected.has(item.slug.toLowerCase()),
    })),
  };
}

const savedSearchSchema: ZodType<SavedSearch> = z.object({
  id: z.string(),
  name: z.string(),
  filters: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
  lastUsedAt: z.string().optional(),
  alertEnabled: z.boolean().optional(),
});

export const searchApi = {
  /**
   * Get filter values from the supported catalog taxonomy endpoints.
   *
   * The real catalog API does not expose /search/facets. Categories and
   * brands are intentionally fetched independently of the current search
   * query because those endpoints return the complete tenant-scoped taxonomy.
   */
  async getFacets(filters: SearchFilters): Promise<SearchFacet[]> {
    const [categories, brands] = await Promise.all([
      catalogApi.getCategories(),
      catalogApi.getBrands(),
    ]);

    return [
      createCatalogFacet(
        'categories',
        'Kategori',
        'category',
        categories,
        filters.categories ?? [],
      ),
      createCatalogFacet('brands', 'Merek', 'brand', brands, filters.brands ?? []),
    ].filter((facet) => facet.values.length > 0);
  },

  /**
   * Save a search for later use. Behind the `savedSearches` capability until the
   * endpoint exists (REQ-004).
   */
  async saveSearch(
    name: string,
    filters: SearchFilters,
    alertEnabled = false,
  ): Promise<SavedSearch> {
    const response = await apiClient('/search/saved', {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify({ name, filters, alertEnabled }),
      schema: savedSearchSchema,
    });

    return response;
  },
};
