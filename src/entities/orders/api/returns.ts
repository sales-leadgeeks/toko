import { useQuery } from '@tanstack/react-query';

import { customerOperationsApi } from '@/lib/api/services/customerOperations';

export const RETURNS_KEY = ['returns', 'mine'] as const;

export function useMyReturnsQuery(options: { enabled: boolean }) {
  return useQuery({
    queryKey: RETURNS_KEY,
    queryFn: () => customerOperationsApi.listReturns(),
    ...options,
  });
}
