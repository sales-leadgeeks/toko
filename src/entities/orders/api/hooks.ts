import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import * as z from 'zod';

import { ordersKeys } from '../keys';
import { OrderDetailSchema, OrderListItemSchema, type OrderDetail } from '../schemas';

import { apiClient, ApiClientError } from '@/lib/api/apiClient';
import { queryKeys } from '@/lib/api/queryKeys';
import { apiArraySchema } from '@/lib/api/schemas';
import { ordersApi } from '@/lib/api/services';
import { type ApiResponse } from '@/lib/api/types';
import { isOrderIdempotencyEnabled, useIdempotencyKey } from '@/shared/lib/idempotency';

const orderPageSchema = z.object({
  data: apiArraySchema(OrderListItemSchema),
  pagination: z.object({ totalItems: z.number().int().nonnegative() }),
});

/** The order history, one page after another. */
export function useOrderHistoryQuery(limit = 20) {
  return useInfiniteQuery({
    queryKey: ordersKeys.history(limit),
    queryFn: async ({ pageParam }) =>
      orderPageSchema.parse(
        await apiClient<unknown>(`/orders?page=${pageParam}&limit=${limit}`, {
          requiresAuth: true,
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: ({ pagination }, _pages, page) =>
      page * limit < pagination.totalItems ? page + 1 : undefined,
  });
}

const UNPAID_REFRESH_MS = 30_000;

/** Unpaid, so the payment provider can change it at any time. A session that ended stops asking. */
function awaitsPayment({ state }: { state: { data?: OrderDetail; error: ApiClientError | null } }) {
  const isRefused = state.error?.status === 401 || state.error?.status === 403;
  return !isRefused && state.data?.status.toLowerCase() === 'pending_payment';
}

/** An order; while it is unpaid it is read again regularly and when the shopper returns. */
export function useOrderQuery(orderId: string) {
  return useQuery<OrderDetail, ApiClientError>({
    queryKey: queryKeys.order(orderId),
    enabled: Boolean(orderId),
    refetchInterval: (query) => (awaitsPayment(query) ? UNPAID_REFRESH_MS : false),
    refetchOnWindowFocus: awaitsPayment,
    queryFn: async () => {
      const response = await apiClient<ApiResponse<any>>(`/orders/${orderId}`, {
        requiresAuth: true,
      });
      // Contract says response is { data: { ... } } or direct object
      const payload = response?.data ?? response;
      return OrderDetailSchema.parse(payload);
    },
  });
}

/**
 * Cancels an order. When `NEXT_PUBLIC_ORDER_IDEMPOTENCY` is on, each cancel action carries an
 * `Idempotency-Key`: a retry after a network failure reuses the key, any server response settles it.
 * An `IDEMPOTENT_REPLAY` error means an earlier attempt already reached the server; callers should
 * report it as "already submitted", and the order is refetched to show its outcome.
 */
export function useCancelOrderMutation(orderId: string) {
  const queryClient = useQueryClient();
  const idempotency = useIdempotencyKey({ enabled: isOrderIdempotencyEnabled() });

  return useMutation({
    mutationFn: async () => {
      try {
        return await ordersApi.cancelOrder(orderId, {
          idempotencyKey: idempotency.getKey(`cancel:${orderId}`),
        });
      } catch (error) {
        // Refused because it is cancelled already, for example by an attempt whose answer got lost.
        if (error instanceof ApiClientError && error.code === 'INVALID_STATE') {
          const { data } = await apiClient<ApiResponse<{ status: string }>>(`/orders/${orderId}`, {
            requiresAuth: true,
          });
          if (['cancelled', 'expired'].includes(data.status.toLowerCase())) return data;
        }
        throw error;
      }
    },
    onSuccess: async () => {
      idempotency.settle();
      await queryClient.invalidateQueries({ queryKey: queryKeys.order(orderId) });
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: async (error) => {
      idempotency.settle(error);
      if (error instanceof ApiClientError && error.status < 500) {
        // Refused: it was paid, expired or cancelled meanwhile. Show what it is now.
        await queryClient.invalidateQueries({ queryKey: queryKeys.order(orderId) });
        await queryClient.invalidateQueries({ queryKey: ['orders'] });
      }
    },
  });
}

export function useOrders(page: number = 1, limit: number = 20) {
  return useQuery({
    queryKey: ordersKeys.list(page, limit),
    queryFn: () => ordersApi.getOrders(page, limit),
    staleTime: 30 * 1000, // 30 seconds
  });
}

export function useShipment(orderId: string) {
  return useQuery({
    queryKey: ordersKeys.shipment(orderId),
    enabled: Boolean(orderId),
    queryFn: () => ordersApi.getShipment(orderId),
    staleTime: 60 * 1000, // 1 minute
  });
}
