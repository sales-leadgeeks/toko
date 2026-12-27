/**
 * URL state of the admin order list (`/admin/orders?q=&status=&from=&to=&page=&order=`), so a
 * filtered list can be linked and the back button works. `order` opens that order's details.
 * Unknown values fall back to the defaults, so a hand-edited URL never sends an invalid filter.
 */
import { datetimeLocalToIso } from './datetime-local';
import { ADMIN_ORDER_STATUSES } from './format';
import { addDays } from './report-range';
import type { AdminOrderListParams, AdminOrderStatus } from './types';

export interface OrderListUrlState {
  q: string;
  status?: AdminOrderStatus;
  /** Inclusive WIB calendar days, `YYYY-MM-DD`. */
  from?: string;
  to?: string;
  page: number;
  order?: string;
  /** Shows the orders of this customer. */
  customer?: string;
}

/** The id becomes a path segment of the detail request, so nothing else may get in. */
const ORDER_ID = /^[\w-]{1,64}$/;

/** Midnight WIB that starts `day`, or `undefined` when it is not a real date. */
function startOfDay(day: string | null | undefined): string | undefined {
  return datetimeLocalToIso(`${day ?? ''}T00:00`) || undefined;
}

export function parseOrderListState(params: URLSearchParams): OrderListUrlState {
  const page = Number.parseInt(params.get('page') ?? '', 10);
  const status = params.get('status') as AdminOrderStatus | null;
  const day = (key: string) => (startOfDay(params.get(key)) ? params.get(key)! : undefined);
  const order = params.get('order');
  const customer = params.get('customer');
  return {
    q: params.get('q') ?? '',
    status: status && ADMIN_ORDER_STATUSES.includes(status) ? status : undefined,
    from: day('from'),
    to: day('to'),
    page: Number.isInteger(page) && page > 0 ? page : 1,
    order: order && ORDER_ID.test(order) ? order : undefined,
    customer: customer && ORDER_ID.test(customer) ? customer : undefined,
  };
}

export function orderListSearch(state: OrderListUrlState): string {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.status) params.set('status', state.status);
  if (state.from) params.set('from', state.from);
  if (state.to) params.set('to', state.to);
  if (state.page > 1) params.set('page', String(state.page));
  if (state.order) params.set('order', state.order);
  if (state.customer) params.set('customer', state.customer);
  return params.toString();
}

/** The API filters `created_at` from `startDate` (inclusive) to `endDate` (exclusive). */
export function orderListFilters(
  state: OrderListUrlState,
): Pick<AdminOrderListParams, 'search' | 'status' | 'startDate' | 'endDate'> {
  return {
    search: state.q || undefined,
    status: state.status,
    startDate: startOfDay(state.from),
    endDate: state.to ? startOfDay(addDays(state.to, 1)) : undefined,
  };
}

/** Link to the order list with one order's details open. */
export function orderDetailHref(orderId: string): string {
  return `/admin/orders?order=${encodeURIComponent(orderId)}`;
}
