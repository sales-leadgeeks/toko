import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { adminApi } from '../api';
import { adminKeys } from '../keys';

import { ADMIN_STALE_TIME as STALE_TIME } from './shared';

export function useAdminAuditLogs(
  params: {
    page?: number;
    limit?: number;
    userId?: string;
    action?: string;
    startDate?: string;
    endDate?: string;
  } = {},
) {
  return useQuery({
    queryKey: adminKeys.auditLogs(params),
    queryFn: () => adminApi.getAuditLogs(params),
    staleTime: STALE_TIME,
    // Keep the table in place while the next page or filter loads.
    placeholderData: keepPreviousData,
  });
}
