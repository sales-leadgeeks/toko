import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { searchApi } from './api';
import { parseSearchStateFromUrl } from './lib/apiParams';
import type { SearchFacet, SearchFilters } from './types';
import { SORT_OPTIONS } from './types';

import { normalizeError } from '@/shared/lib/normalizeError';
import { capturePosthogEvent } from '@/shared/telemetry/posthog';
import { captureSentryException } from '@/shared/telemetry/sentry';
import { useToast } from '@/shared/ui/toast';

export { SORT_OPTIONS, parseSearchStateFromUrl };

// Catalog taxonomy does not change with the active search filters, so the key is
// stable and selecting a category or brand does not refetch both lists.
const FACETS_KEY = ['search', 'facets'] as const;

export function useSearchFacetsQuery(filters: SearchFilters, options?: { enabled?: boolean }) {
  return useQuery<SearchFacet[]>({
    queryKey: FACETS_KEY,
    queryFn: () => searchApi.getFacets(filters),
    // Catalog taxonomy is available even before a query or filter is active.
    enabled: options?.enabled !== false,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

export function useSaveSearchMutation() {
  const { toast } = useToast();
  const t = useTranslations('catalog.savedSearch');

  return useMutation({
    mutationFn: ({
      name,
      filters,
      alertEnabled,
    }: {
      name: string;
      filters: SearchFilters;
      alertEnabled?: boolean;
    }) => searchApi.saveSearch(name, filters, alertEnabled),
    onSuccess: (data) => {
      capturePosthogEvent('search_save', { searchId: data.id, name: data.name });
      toast({
        id: 'search-save-success',
        title: t('saved'),
        description: t('savedDescription', { name: data.name }),
        variant: 'success',
      });
    },
    onError: (error) => {
      captureSentryException(error, { tags: { feature: 'search', action: 'save' } });
      toast({
        id: 'search-save-error',
        title: t('saveError'),
        description: normalizeError(error),
        variant: 'destructive',
      });
    },
  });
}

export function useSearchUrl(filters: SearchFilters, basePath = '/products') {
  return useMemo(() => buildSearchUrl(filters, basePath), [filters, basePath]);
}

export function buildSearchUrl(filters: SearchFilters, basePath = '/products'): string {
  const params = new URLSearchParams();

  if (filters.query) params.set('q', filters.query);
  if (filters.categories?.length) params.set('categories', filters.categories.join(','));
  if (filters.brands?.length) params.set('brands', filters.brands.join(','));
  if (filters.priceRange) params.set('price', `${filters.priceRange[0]},${filters.priceRange[1]}`);
  if (filters.rating !== null && filters.rating !== undefined)
    params.set('rating', filters.rating.toString());
  if (filters.inStockOnly) params.set('inStock', 'true');
  if (filters.discountOnly) params.set('discount', 'true');
  if (filters.sortBy && filters.sortBy !== 'relevance') params.set('sort', filters.sortBy);
  if (filters.page && filters.page > 1) params.set('page', filters.page.toString());
  if (filters.pageSize && filters.pageSize !== 12) params.set('limit', filters.pageSize.toString());
  if (filters.attributes) {
    Object.entries(filters.attributes).forEach(([key, values]) => {
      if (values.length) params.set(`attr_${key}`, values.join(','));
    });
  }

  return `${basePath}?${params.toString()}`;
}

export function useSearchStateFromUrl(searchParams: URLSearchParams): SearchFilters {
  const searchKey = searchParams.toString();
  // Keyed on the serialized params so a new-but-equal URLSearchParams instance is a cache hit.
  return useMemo(() => parseSearchStateFromUrl(new URLSearchParams(searchKey)), [searchKey]);
}

export function useActiveFilterCount(filters: SearchFilters) {
  return useMemo(() => {
    let count = 0;
    if (filters.query) count++;
    if (filters.categories?.length) count += filters.categories.length;
    if (filters.brands?.length) count += filters.brands.length;
    if (filters.rating) count++;
    if (filters.inStockOnly) count++;
    if (filters.discountOnly) count++;
    if (filters.priceRange && (filters.priceRange[0] > 0 || filters.priceRange[1] < 10000000))
      count++;
    if (filters.attributes) {
      Object.values(filters.attributes).forEach((values) => {
        count += values.length;
      });
    }
    return count;
  }, [filters]);
}
