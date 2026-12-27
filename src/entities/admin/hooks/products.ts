import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminApi } from '../api';
import { adminKeys } from '../keys';
import type { AdminProductInput, AdminProductListParams } from '../types';

import { invalidateCatalog } from './catalog-ops';
import { ADMIN_STALE_TIME as STALE_TIME } from './shared';

export function useAdminProducts(
  params: AdminProductListParams = {},
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: adminKeys.products(params),
    queryFn: () => adminApi.getProducts(params),
    enabled: options.enabled ?? true,
    staleTime: STALE_TIME,
  });
}

export function useAdminProduct(id: string | undefined) {
  return useQuery({
    queryKey: adminKeys.product(id ?? ''),
    queryFn: () => adminApi.getProduct(id as string),
    enabled: Boolean(id),
    staleTime: STALE_TIME,
    // Fills the edit form, which must start from the current stock and prices.
    refetchOnMount: 'always',
    gcTime: 0,
  });
}

export function useCreateAdminProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: AdminProductInput) => adminApi.createProduct(data),
    // New products add inventory rows and can change the dashboard stock counts.
    // Also after a failure: the answer can get lost although the product was created.
    onSettled: () => invalidateCatalog(queryClient),
  });
}

export function useUpdateAdminProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: AdminProductInput }) =>
      adminApi.updateProduct(id, data),
    // Also after a failure: the API saves step by step, so a refused request can be saved in part.
    onSettled: () => invalidateCatalog(queryClient),
  });
}

export function useDeleteAdminProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminApi.deleteProduct(id),
    onSuccess: () => invalidateCatalog(queryClient),
  });
}

export function useUpdateAdminProductStock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, stock, inStock }: { id: string; stock?: number; inStock?: boolean }) =>
      adminApi.updateProductStock(id, { stock, inStock }),
    // Quick stock edits move the inventory list and the dashboard low-stock cards.
    onSuccess: () => invalidateCatalog(queryClient),
  });
}
