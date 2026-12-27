'use client';

import { useQueries } from '@tanstack/react-query';
import { useEffect } from 'react';

import { catalogKeys } from '@/entities/catalog/keys';
import { ApiClientError } from '@/lib/api/apiClient';
import { catalogApi } from '@/lib/api/services/catalog';
import type { Product } from '@/lib/api/types';
import { useCompareStore } from '@/stores/compare-store';

export interface UseCompareProductsResult {
  /** The selected products that could be loaded, in the order they were added. */
  products: Product[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

/** Loads the products selected for comparison and drops those the store no longer sells. */
export function useCompareProducts(): UseCompareProductsResult {
  const slugs = useCompareStore((state) => state.slugs);
  const remove = useCompareStore((state) => state.remove);
  const queries = useQueries({
    queries: slugs.map((slug) => ({
      queryKey: catalogKeys.product(slug),
      queryFn: () => catalogApi.getProduct(slug),
      staleTime: 60 * 1000,
    })),
  });

  const goneSlug = slugs.find((_, index) => {
    const error = queries[index]?.error;
    return error instanceof ApiClientError && error.status === 404;
  });
  useEffect(() => {
    if (goneSlug) remove(goneSlug);
  }, [goneSlug, remove]);

  return {
    products: queries.flatMap(({ data }) => (data ? [data] : [])),
    isLoading: queries.some((query) => query.isLoading),
    isError: queries.some((query) => query.isError),
    refetch: () => queries.forEach((query) => query.isError && void query.refetch()),
  };
}
