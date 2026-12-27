import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminApi } from '../api';
import { adminKeys } from '../keys';
import type { AdminRefundNeededListParams } from '../types';

import { ADMIN_STALE_TIME as STALE_TIME } from './shared';

export function useAdminRefundNeededPayments(
  params: AdminRefundNeededListParams = {},
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: adminKeys.refundNeeded(params),
    queryFn: () => adminApi.getRefundNeededPayments(params),
    enabled: options.enabled ?? true,
    staleTime: STALE_TIME,
  });
}

export function useMarkPaymentRefunded() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminApi.markPaymentRefunded(id),
    // Invalidate on error too: a 409 means the row left the set elsewhere.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'payments', 'refund-needed'] });
      // The order list and detail show the payment status.
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'order'] });
    },
  });
}
