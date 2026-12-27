import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminApi } from '../api';
import { adminKeys } from '../keys';
import type {
  AdminFlashSale,
  AdminFlashSaleInput,
  AdminFlashSaleStatus,
  AdminFlashSaleUpdateInput,
} from '../types';

import { ADMIN_STALE_TIME as STALE_TIME } from './shared';

export function useAdminFlashSales() {
  return useQuery({
    queryKey: adminKeys.flashSales(),
    queryFn: () => adminApi.getFlashSales(),
    staleTime: STALE_TIME,
  });
}

export function useAdminFlashSale(id: string | undefined) {
  return useQuery({
    queryKey: adminKeys.flashSale(id ?? ''),
    queryFn: () => adminApi.getFlashSale(id as string),
    enabled: Boolean(id),
    staleTime: STALE_TIME,
    // Fills the edit form, which sends everything back: it must not start from an old answer.
    refetchOnMount: 'always',
    gcTime: 0,
  });
}

export function useCreateAdminFlashSale() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: AdminFlashSaleInput) => adminApi.createFlashSale(data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'flash-sales'] });
    },
  });
}

export function useUpdateAdminFlashSale() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: AdminFlashSaleUpdateInput }) =>
      adminApi.updateFlashSale(id, data),
    onSuccess: (_result, { id }) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'flash-sales'] });
      void queryClient.invalidateQueries({ queryKey: adminKeys.flashSale(id) });
    },
  });
}

export function useUpdateAdminFlashSaleStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: AdminFlashSaleStatus }) =>
      adminApi.updateFlashSaleStatus(id, status),
    onSuccess: (result, { id }) => {
      queryClient.setQueryData<AdminFlashSale>(adminKeys.flashSale(id), (sale) =>
        sale ? { ...sale, status: result.status } : sale,
      );
      void queryClient.invalidateQueries({ queryKey: ['admin', 'flash-sales'] });
      void queryClient.invalidateQueries({ queryKey: adminKeys.flashSale(id) });
    },
  });
}
