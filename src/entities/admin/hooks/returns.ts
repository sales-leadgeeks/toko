import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminOperationsApi } from '../api';
import { adminKeys } from '../keys';
import type { ReturnStatus } from '../types';

import { ADMIN_STALE_TIME as STALE_TIME } from './shared';

export function useAdminReturns() {
  return useQuery({
    queryKey: adminKeys.returns(),
    queryFn: () => adminOperationsApi.listReturns(),
    staleTime: STALE_TIME,
  });
}

/** A refused change means the list on screen is out of date, so refresh after failures too. */
function useReturnMutation<TVariables, TData>(
  mutationFn: (variables: TVariables) => Promise<TData>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminKeys.returns() }),
  });
}

export function useUpdateAdminReturn() {
  return useReturnMutation(({ id, status }: { id: string; status: ReturnStatus }) =>
    adminOperationsApi.updateReturn(id, status),
  );
}

/** A refund also changes the payment of the order and the net revenue. */
export function useRefundAdminReturn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; amount?: number; reason?: string }) =>
      adminOperationsApi.refundReturn(id, input),
    onSettled: () => {
      for (const queryKey of [
        adminKeys.returns(),
        ['admin', 'orders'],
        ['admin', 'order'],
        ['admin', 'analytics'],
        ['admin', 'reports'],
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}
