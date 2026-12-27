import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminApi } from '../api';
import { adminKeys } from '../keys';

export function useAdminCustomers(options: { enabled?: boolean } = {}) {
  return useQuery({
    enabled: options.enabled ?? true,
    queryKey: adminKeys.customers(),
    queryFn: () => adminApi.getCustomers(),
    staleTime: 30_000,
  });
}

export function useAdminSubscribers(params: { limit?: number; offset?: number } = {}) {
  return useQuery({
    queryKey: adminKeys.subscribers(params),
    queryFn: () => adminApi.getSubscribers(params),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}

export function useStoreSettings() {
  return useQuery({
    queryKey: adminKeys.settings(),
    queryFn: () => adminApi.getSettings(),
    staleTime: 30_000,
    // Fills the settings form, which sends everything back: it must not start from an old answer.
    refetchOnMount: 'always',
    gcTime: 0,
  });
}

export function useUpdateStoreSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings: Record<string, unknown>) => adminApi.updateSettings(settings),
    onSuccess: (data) => {
      queryClient.setQueryData(adminKeys.settings(), data);
    },
  });
}
