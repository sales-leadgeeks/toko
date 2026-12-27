import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { adminApi } from '../api';
import { adminKeys } from '../keys';
import type { AdminOrderListParams, AdminOrderStatus, ShipmentData } from '../types';

import { invalidateCatalog } from './catalog-ops';
import { ADMIN_STALE_TIME as STALE_TIME } from './shared';

import { ApiClientError } from '@/lib/api/apiClient';

export function useAdminOrders(
  params: AdminOrderListParams = {},
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: adminKeys.orders(params),
    queryFn: () => adminApi.getOrders(params),
    enabled: options.enabled ?? true,
    staleTime: STALE_TIME,
  });
}

export function useAdminOrder(id: string | undefined) {
  return useQuery({
    queryKey: adminKeys.order(id ?? ''),
    queryFn: () => adminApi.getOrder(id as string),
    enabled: Boolean(id),
    staleTime: STALE_TIME,
  });
}

export function useAdminOrderStats(params: { startDate?: string; endDate?: string } = {}) {
  return useQuery({
    queryKey: adminKeys.orderStats(params),
    queryFn: () => adminApi.getOrderStats(params),
    staleTime: STALE_TIME,
  });
}

/**
 * Order changes also move the refund list, the revenue figures and, when a payment is settled or
 * an unpaid order cancelled, the stock. A refused change means the list on screen is out of date,
 * so refresh after failures too.
 */
function useOrderMutation<TVariables, TData>(
  mutationFn: (variables: TVariables) => Promise<TData>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => {
      for (const queryKey of [
        ['admin', 'orders'],
        ['admin', 'order'],
        ['admin', 'payments'],
        ['admin', 'reports'],
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
      invalidateCatalog(queryClient);
    },
  });
}

export function useUpdateAdminOrderStatus() {
  return useOrderMutation(
    async ({
      id,
      status,
      from,
    }: {
      id: string;
      status: AdminOrderStatus;
      /** The status staff saw. Given, the change is refused when the order has moved on. */
      from?: AdminOrderStatus;
    }) => {
      if (from) {
        const current = await adminApi.getOrder(id);
        if (current.status !== from) {
          throw new ApiClientError('order status changed', 'ORDER_STATUS_CHANGED', 409);
        }
      }
      return adminApi.updateOrderStatus(id, status);
    },
  );
}

export function useConfirmAdminOrderPayment() {
  return useOrderMutation(({ id, note }: { id: string; note?: string }) =>
    adminApi.confirmOrderPayment(id, note),
  );
}

export function useCreateAdminShipment() {
  return useOrderMutation(
    ({ orderId, courier, trackingNumber }: { orderId: string } & ShipmentData) =>
      adminApi.createShipment(orderId, { courier, trackingNumber }),
  );
}

export function useDownloadAdminInvoice() {
  return useMutation({
    mutationFn: ({ id, orderNumber }: { id: string; orderNumber?: string | null }) =>
      adminApi.downloadOrderInvoice(id, orderNumber),
  });
}

/**
 * Order numbers by id for lists that only carry the order's UUID (returns, tickets). One request
 * for the most recent orders covers nearly all of them; older ones keep a short reference.
 */
export function useAdminOrderNumbers(
  options: { enabled?: boolean } = {},
): ReadonlyMap<string, string> {
  const params = { page: 1, limit: 100 };
  const { data } = useQuery({
    queryKey: adminKeys.orders(params),
    queryFn: () => adminApi.getOrders(params),
    enabled: options.enabled ?? true,
    staleTime: 5 * 60_000,
  });
  return useMemo(
    () =>
      new Map((data?.data ?? []).flatMap((o) => (o.orderNumber ? [[o.id, o.orderNumber]] : []))),
    [data],
  );
}
