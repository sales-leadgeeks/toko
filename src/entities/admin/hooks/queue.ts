import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminApi } from '../api';
import { adminKeys } from '../keys';

import { ADMIN_STALE_TIME as STALE_TIME } from './shared';

export function useAdminDeadLetterQueue(params: { limit?: number; offset?: number } = {}) {
  return useQuery({
    queryKey: adminKeys.deadLetters(params),
    queryFn: () => adminApi.getDeadLetterQueue(params),
    staleTime: STALE_TIME,
  });
}

export function useReplayDeadLetter() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => adminApi.replayDeadLetter(ids),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'queue'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'webhook-deliveries'] });
    },
  });
}
