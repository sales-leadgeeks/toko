import type {
  AdminOrder,
  AdminOrderDetail,
  AdminOrderListParams,
  AdminOrderStats,
  AdminOrderStatus,
  ShipmentData,
} from '../types';

import { buildQuery } from './query';

import { apiClient, apiDownload } from '@/lib/api/apiClient';
import type { ApiResponse, PaginatedResponse } from '@/lib/api/types';
import { saveBlob } from '@/shared/lib/download';

export const adminOrdersApi = {
  async getOrders(params: AdminOrderListParams = {}): Promise<PaginatedResponse<AdminOrder>> {
    return apiClient<PaginatedResponse<AdminOrder>>(`/admin/orders${buildQuery(params)}`, {
      requiresAuth: true,
    });
  },

  async getOrder(id: string): Promise<AdminOrderDetail> {
    const response = await apiClient<ApiResponse<AdminOrderDetail>>(`/admin/orders/${id}`, {
      requiresAuth: true,
    });
    return response.data;
  },

  async getOrderStats(
    params: { startDate?: string; endDate?: string } = {},
  ): Promise<AdminOrderStats> {
    const response = await apiClient<ApiResponse<AdminOrderStats>>(
      `/admin/orders/stats${buildQuery(params)}`,
      { requiresAuth: true },
    );
    return response.data;
  },

  async updateOrderStatus(id: string, status: AdminOrderStatus): Promise<void> {
    await apiClient<void>(`/admin/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
      requiresAuth: true,
    });
  },

  /** Settles a manual transfer: the order becomes PAID and its stock is committed. */
  async confirmOrderPayment(id: string, note?: string): Promise<void> {
    await apiClient<unknown>(`/admin/orders/${id}/confirm-payment`, {
      method: 'POST',
      body: JSON.stringify({ note: note ?? '' }),
      requiresAuth: true,
    });
  },

  /** Saves the PDF invoice; the server's file name wins. */
  async downloadOrderInvoice(id: string, orderNumber?: string | null): Promise<void> {
    const { blob, filename } = await apiDownload(`/admin/orders/${id}/invoice`, {
      requiresAuth: true,
    });
    saveBlob(blob, filename ?? `invoice-${orderNumber || id}.pdf`);
  },

  async createShipment(orderId: string, data: ShipmentData): Promise<unknown> {
    return apiClient<unknown>(`/admin/orders/${orderId}/shipment`, {
      method: 'POST',
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },
};
