import type { Route } from 'next';

/** The Help Center with a new ticket already about this order. */
export function orderSupportHref(orderId: string, subject: string): Route {
  return `/account/support?${new URLSearchParams({ orderId, subject }).toString()}` as Route;
}
