/** What staff may do with an order, mirroring the status rules of the API. */
import type { AdminOrder, AdminOrderStatus } from './types';

import { ApiClientError } from '@/lib/api/apiClient';

/**
 * `allowedOrderTransitions` in `internal/order/admin_handlers.go`. PAID is missing on purpose: it is
 * reached by confirming the payment, and EXPIRED only by the system.
 */
const TRANSITIONS: Record<AdminOrderStatus, AdminOrderStatus[]> = {
  PENDING_PAYMENT: ['CANCELLED'],
  PAID: ['PACKED', 'CANCELLED'],
  PACKED: ['SHIPPED'],
  SHIPPED: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
  EXPIRED: [],
};

/**
 * The money of an order can go back while the order stays "paid", through a return. The API would
 * still let it be packed and shipped.
 */
const isRefunded = (order: Pick<AdminOrder, 'paymentStatus'>) => order.paymentStatus === 'REFUNDED';

export function allowedTargets(
  order: Pick<AdminOrder, 'status' | 'paymentStatus'>,
): AdminOrderStatus[] {
  const targets = TRANSITIONS[order.status] ?? [];
  return isRefunded(order)
    ? targets.filter((target) => target !== 'PACKED' && target !== 'SHIPPED')
    : targets;
}

export function canCreateShipment(order: AdminOrder): boolean {
  return (
    (order.status === 'PAID' || order.status === 'PACKED') &&
    !order.trackingNumber &&
    !isRefunded(order)
  );
}

export function canConfirmPayment(order: AdminOrder): boolean {
  return order.status === 'PENDING_PAYMENT' && order.paymentStatus !== 'REFUNDED';
}

const UNFULFILLABLE: ReadonlySet<AdminOrderStatus> = new Set([
  'PENDING_PAYMENT',
  'CANCELLED',
  'EXPIRED',
]);

/** Paid for, but no longer going to be fulfilled: the order is on `/admin/refunds`. */
export function needsRefund(order: Pick<AdminOrder, 'status' | 'paymentStatus'>): boolean {
  return order.paymentStatus === 'PAID' && UNFULFILLABLE.has(order.status);
}

/** A status change that deserves a question first (message keys under `admin.orders.confirm`). */
export type StatusConfirmation =
  | 'cancelUnpaid'
  | 'cancelPaid'
  | 'cancelPartlyRefunded'
  | 'cancelRefunded'
  | 'shipWithoutTracking';

export function confirmationFor(
  order: AdminOrder,
  target: AdminOrderStatus,
): StatusConfirmation | null {
  if (target === 'CANCELLED') {
    if (isRefunded(order)) return 'cancelRefunded';
    // Not on `/admin/refunds`, which lists untouched payments only, so the dialog has to say it.
    if (order.paymentStatus === 'PARTIALLY_REFUNDED') return 'cancelPartlyRefunded';
    return order.status === 'PAID' ? 'cancelPaid' : 'cancelUnpaid';
  }
  if (target === 'SHIPPED' && !order.trackingNumber) return 'shipWithoutTracking';
  return null;
}

/** Message keys under `admin.orders.apiErrors`. */
export type OrderApiError = 'statusChanged' | 'shipmentExists' | 'notFound';

export function orderApiError(error: unknown): OrderApiError | null {
  if (!(error instanceof ApiClientError)) return null;
  if (error.status === 404) return 'notFound';
  if (error.status !== 409) return null;
  return error.code === 'ALREADY_EXISTS' ? 'shipmentExists' : 'statusChanged';
}
