import type {
  AdminFlashSale,
  AdminFlashSaleInput,
  AdminFlashSaleStatus,
  AdminFlashSaleStatusUpdate,
  AdminFlashSaleUpdateInput,
} from '../types';

import { buildQuery } from './query';

import { apiClient } from '@/lib/api/apiClient';
import type { ApiResponse, PaginatedResponse } from '@/lib/api/types';

/** Rows per request, the most the endpoint allows. */
const PAGE_ROWS = 100;
/** Stops a runaway loop; 20 pages is 2,000 campaign items. */
const MAX_PAGES = 20;

export const adminFlashSalesApi = {
  /**
   * Every campaign, newest first. The endpoint applies `limit` to campaign items rather than to
   * campaigns, so one page can cut a campaign short or leave others out, while `totalItems` counts
   * campaigns. Reading on until a page is not full, and joining the parts, gives the whole list.
   */
  async getFlashSales(): Promise<AdminFlashSale[]> {
    const campaigns = new Map<string, AdminFlashSale>();
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const { data } = await apiClient<PaginatedResponse<AdminFlashSale>>(
        `/admin/flash-sales${buildQuery({ page, limit: PAGE_ROWS })}`,
        { requiresAuth: true },
      );
      let rows = 0;
      for (const campaign of data ?? []) {
        rows += Math.max(1, campaign.items.length);
        const known = campaigns.get(campaign.id);
        const knownItems = new Set(known?.items.map((item) => item.id));
        campaigns.set(campaign.id, {
          ...campaign,
          items: [
            ...(known?.items ?? []),
            ...campaign.items.filter((item) => !knownItems.has(item.id)),
          ],
        });
      }
      if (rows < PAGE_ROWS) break;
    }
    return [...campaigns.values()];
  },

  async getFlashSale(id: string): Promise<AdminFlashSale> {
    const response = await apiClient<ApiResponse<AdminFlashSale>>(`/admin/flash-sales/${id}`, {
      requiresAuth: true,
    });
    return response.data;
  },

  async createFlashSale(data: AdminFlashSaleInput): Promise<{ id: string }> {
    const response = await apiClient<ApiResponse<{ id: string }>>('/admin/flash-sales', {
      method: 'POST',
      body: JSON.stringify(data),
      requiresAuth: true,
    });
    return response.data;
  },

  async updateFlashSale(id: string, data: AdminFlashSaleUpdateInput): Promise<AdminFlashSale> {
    const response = await apiClient<ApiResponse<AdminFlashSale>>(`/admin/flash-sales/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
      requiresAuth: true,
    });
    // An API without the full-update PATCH applies only the status and answers
    // {id,status,updatedAt}; fail loudly instead of reporting the edit as saved.
    if (!response.data?.name || !Array.isArray(response.data.items)) {
      throw new Error('Flash sale update was not applied: the API returned a status-only response');
    }
    return response.data;
  },

  async updateFlashSaleStatus(
    id: string,
    status: AdminFlashSaleStatus,
  ): Promise<AdminFlashSaleStatusUpdate> {
    const response = await apiClient<ApiResponse<AdminFlashSaleStatusUpdate>>(
      `/admin/flash-sales/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
        requiresAuth: true,
      },
    );
    return response.data;
  },
};
