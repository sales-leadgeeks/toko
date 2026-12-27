import { describe, expect, it } from 'vitest';

import { orderListFilters, orderListSearch, parseOrderListState } from './order-list-params';
import {
  allowedTargets,
  canConfirmPayment,
  canCreateShipment,
  confirmationFor,
  needsRefund,
  orderApiError,
} from './order-workflow';
import type { AdminOrder, AdminOrderStatus } from './types';

import { ApiClientError } from '@/lib/api/apiClient';

const order = (patch: Partial<AdminOrder>): AdminOrder => ({
  id: 'o1',
  status: 'PAID',
  paymentStatus: 'PAID',
  currency: 'IDR',
  total: 1,
  subtotal: 1,
  discount: 0,
  tax: 0,
  shipping: 0,
  itemsCount: 1,
  createdAt: '2026-10-01T00:00:00Z',
  updatedAt: '2026-10-01T00:00:00Z',
  ...patch,
});

describe('order workflow', () => {
  it.each<[AdminOrderStatus, AdminOrderStatus[]]>([
    ['PENDING_PAYMENT', ['CANCELLED']],
    ['PAID', ['PACKED', 'CANCELLED']],
    ['PACKED', ['SHIPPED']],
    ['SHIPPED', ['OUT_FOR_DELIVERY']],
    ['OUT_FOR_DELIVERY', ['DELIVERED']],
    ['DELIVERED', []],
    ['CANCELLED', []],
    ['EXPIRED', []],
  ])('from %s only offers what the API accepts', (status, targets) => {
    expect(allowedTargets(order({ status }))).toEqual(targets);
  });

  it('knows which paid orders need a refund', () => {
    expect(needsRefund(order({ status: 'CANCELLED' }))).toBe(true);
    expect(needsRefund(order({ status: 'EXPIRED' }))).toBe(true);
    expect(needsRefund(order({ status: 'PAID' }))).toBe(false);
    expect(needsRefund(order({ status: 'CANCELLED', paymentStatus: 'EXPIRED' }))).toBe(false);
    expect(needsRefund(order({ status: 'CANCELLED', paymentStatus: 'REFUNDED' }))).toBe(false);
  });

  it('asks before cancelling, and before shipping without a tracking number', () => {
    expect(confirmationFor(order({ status: 'PENDING_PAYMENT' }), 'CANCELLED')).toBe('cancelUnpaid');
    expect(confirmationFor(order({}), 'CANCELLED')).toBe('cancelPaid');
    expect(confirmationFor(order({}), 'PACKED')).toBeNull();
    expect(confirmationFor(order({ paymentStatus: 'REFUNDED' }), 'CANCELLED')).toBe(
      'cancelRefunded',
    );
    expect(confirmationFor(order({ paymentStatus: 'PARTIALLY_REFUNDED' }), 'CANCELLED')).toBe(
      'cancelPartlyRefunded',
    );
    expect(confirmationFor(order({ status: 'PACKED' }), 'SHIPPED')).toBe('shipWithoutTracking');
    expect(
      confirmationFor(order({ status: 'PACKED', trackingNumber: 'X1' }), 'SHIPPED'),
    ).toBeNull();
  });

  it('offers payment confirmation and shipment only while they are possible', () => {
    expect(canConfirmPayment(order({ status: 'PENDING_PAYMENT', paymentStatus: '' }))).toBe(true);
    expect(canConfirmPayment(order({}))).toBe(false);
    expect(canCreateShipment(order({}))).toBe(true);
    expect(canCreateShipment(order({ trackingNumber: 'X1' }))).toBe(false);
    expect(canCreateShipment(order({ status: 'SHIPPED' }))).toBe(false);
  });

  it('names the refusals of the API', () => {
    const error = (status: number, code: string) => new ApiClientError('raw', code, status);
    expect(orderApiError(error(409, 'INVALID_STATE'))).toBe('statusChanged');
    expect(orderApiError(error(409, 'ORDER_STATUS_CHANGED'))).toBe('statusChanged');
    expect(orderApiError(error(409, 'ALREADY_EXISTS'))).toBe('shipmentExists');
    expect(orderApiError(error(404, 'NOT_FOUND'))).toBe('notFound');
    expect(orderApiError(error(500, 'INTERNAL'))).toBeNull();
  });
});

describe('order list URL state', () => {
  it('round-trips and drops unknown values', () => {
    const search =
      'q=ORD-1&status=PAID&from=2026-11-30&to=2026-11-30&page=2&order=17d45211-6b03-4918-965e-4bb1ada96128';
    expect(orderListSearch(parseOrderListState(new URLSearchParams(search)))).toBe(search);
    expect(
      parseOrderListState(new URLSearchParams('status=paid&from=2026-02-30&page=0&order=../x')),
    ).toEqual({ q: '', status: undefined, from: undefined, to: undefined, page: 1 });
  });

  it('filters whole WIB days, the last one included', () => {
    const state = parseOrderListState(new URLSearchParams('from=2026-11-30&to=2026-11-30'));
    expect(orderListFilters(state)).toEqual({
      search: undefined,
      status: undefined,
      startDate: '2026-11-29T17:00:00.000Z',
      endDate: '2026-11-30T17:00:00.000Z',
    });
  });

  it('does not send goods whose money went back through a return', () => {
    expect(allowedTargets(order({ paymentStatus: 'REFUNDED' }))).toEqual(['CANCELLED']);
    expect(canCreateShipment(order({ paymentStatus: 'REFUNDED' }))).toBe(false);
    expect(canCreateShipment(order({ paymentStatus: 'PARTIALLY_REFUNDED' }))).toBe(true);
  });
});
