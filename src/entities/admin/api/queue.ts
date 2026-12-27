import type { DeadLetterEntry, DeadLetterReplayResult } from '../types';

import { buildQuery } from './query';

import { apiClient } from '@/lib/api/apiClient';

export const adminQueueApi = {
  /** Jobs that failed for good, of every kind. */
  async getDeadLetterQueue(
    params: { limit?: number; offset?: number } = {},
  ): Promise<{ data: DeadLetterEntry[]; total: number }> {
    const response = await apiClient<{ data: DeadLetterEntry[] | null; total: number }>(
      `/admin/queue/dlq${buildQuery(params)}`,
      { requiresAuth: true },
    );
    return { data: response.data ?? [], total: response.total ?? 0 };
  },

  /** Queues the entries again; one that cannot be queued is reported in `failed`. */
  async replayDeadLetter(ids: string[]): Promise<DeadLetterReplayResult> {
    return apiClient<DeadLetterReplayResult>('/admin/queue/dlq/replay', {
      method: 'POST',
      body: JSON.stringify({ ids }),
      requiresAuth: true,
    });
  },
};
