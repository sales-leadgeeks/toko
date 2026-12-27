import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminApi } from '../api';
import { adminKeys } from '../keys';
import type { AdminTaxonomyInput } from '../types';

import { invalidateCatalog } from './catalog-ops';
import { ADMIN_STALE_TIME as STALE_TIME } from './shared';

type TaxonomyUpdate = { id: string; data: AdminTaxonomyInput };

/** Products carry the name and the id of their category and brand, so both sides are refreshed. */
function useTaxonomyMutation<TVariables, TData>(
  mutationFn: (variables: TVariables) => Promise<TData>,
) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => invalidateCatalog(queryClient) });
}

export function useAdminCategories() {
  return useQuery({
    queryKey: adminKeys.categories(),
    queryFn: () => adminApi.getCategories(),
    staleTime: STALE_TIME,
  });
}

export function useCreateAdminCategory() {
  return useTaxonomyMutation((data: AdminTaxonomyInput) => adminApi.createCategory(data));
}

export function useUpdateAdminCategory() {
  return useTaxonomyMutation(({ id, data }: TaxonomyUpdate) => adminApi.updateCategory(id, data));
}

export function useDeleteAdminCategory() {
  return useTaxonomyMutation((id: string) => adminApi.deleteCategory(id));
}

export function useAdminBrands() {
  return useQuery({
    queryKey: adminKeys.brands(),
    queryFn: () => adminApi.getBrands(),
    staleTime: STALE_TIME,
  });
}

export function useCreateAdminBrand() {
  return useTaxonomyMutation((data: AdminTaxonomyInput) => adminApi.createBrand(data));
}

export function useUpdateAdminBrand() {
  return useTaxonomyMutation(({ id, data }: TaxonomyUpdate) => adminApi.updateBrand(id, data));
}

export function useDeleteAdminBrand() {
  return useTaxonomyMutation((id: string) => adminApi.deleteBrand(id));
}
