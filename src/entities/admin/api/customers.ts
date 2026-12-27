import type { AdminCustomer, AdminSubscriber } from '../types';

import { buildQuery } from './query';

import { apiClient } from '@/lib/api/apiClient';
import type { ApiResponse } from '@/lib/api/types';

export const adminCustomersApi = {
  /** Everyone who has ordered from this store (not paginated). */
  async getCustomers(): Promise<AdminCustomer[]> {
    const response = await apiClient<ApiResponse<AdminCustomer[]>>('/admin/customers', {
      requiresAuth: true,
    });
    return response.data ?? [];
  },

  async getSubscribers(
    params: { limit?: number; offset?: number } = {},
  ): Promise<{ data: AdminSubscriber[]; total: number }> {
    const response = await apiClient<{ data: AdminSubscriber[] | null; meta: { total: number } }>(
      `/admin/newsletter/subscribers${buildQuery(params)}`,
      { requiresAuth: true },
    );
    return { data: response.data ?? [], total: response.meta?.total ?? 0 };
  },
};
