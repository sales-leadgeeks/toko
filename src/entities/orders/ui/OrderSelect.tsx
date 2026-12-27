'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { useOrderQuery, useOrders } from '../api/hooks';
import { orderReference } from '../reference';

import type { Order } from '@/lib/api/types';
import { humanizeStatus, orderStatusLabel } from '@/shared/i18n/status';
import { useFormat } from '@/shared/i18n/use-format';

/** The most orders the API lists in one request. */
const MAX_ORDERS = 100;

/** What an order needs to be picked; the list and a single order both have it. */
export type SelectableOrder = Pick<Order, 'id' | 'orderNumber' | 'createdAt'> & {
  status: string;
};

const NO_ORDERS: SelectableOrder[] = [];

/**
 * The shopper's latest orders. `requestedId` is an order the page was opened for; it is added when
 * it is older than those, or when the list cannot be loaded.
 */
export function useMyRecentOrders(requestedId = '') {
  const query = useOrders(1, MAX_ORDERS);
  const recent: SelectableOrder[] = query.data?.data ?? NO_ORDERS;
  const isMissing =
    Boolean(requestedId) && !query.isLoading && !recent.some(({ id }) => id === requestedId);
  const { data: requested, isLoading: isRequestedLoading } = useOrderQuery(
    isMissing ? requestedId : '',
  );
  const orders = useMemo<SelectableOrder[]>(
    () => (isMissing && requested ? [requested, ...recent] : recent),
    [isMissing, recent, requested],
  );
  return { ...query, isLoading: query.isLoading || isRequestedLoading, orders };
}

/** An order's number for a record that only has its id. */
export function referenceForOrderId(orders: SelectableOrder[], orderId: string): string {
  return orderReference(orders.find((order) => order.id === orderId) ?? { id: orderId });
}

interface OrderSelectProps {
  id: string;
  orders: SelectableOrder[];
  value: string;
  onChange: (orderId: string) => void;
  /** Text of the empty first option. */
  placeholder: string;
  required?: boolean;
  disabled?: boolean;
}

/** Picks one of the shopper's own orders, so nobody has to type an order id. */
export function OrderSelect({
  id,
  orders,
  value,
  onChange,
  placeholder,
  required,
  disabled,
}: OrderSelectProps) {
  const t = useTranslations('account');
  const fmt = useFormat();

  return (
    <select
      id={id}
      value={orders.some((order) => order.id === value) ? value : ''}
      onChange={(event) => onChange(event.target.value)}
      required={required}
      disabled={disabled}
      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
    >
      <option value="">{placeholder}</option>
      {orders.map((order) => (
        <option key={order.id} value={order.id}>
          {[
            orderReference(order),
            fmt.date(order.createdAt, 'short'),
            orderStatusLabel(t, order.status) ?? humanizeStatus(order.status),
          ].join(' · ')}
        </option>
      ))}
    </select>
  );
}
