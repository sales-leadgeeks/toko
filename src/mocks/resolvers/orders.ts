import { buildInvoicePdf } from '../factories/invoice';
import { buildOrderDetail, buildOrderList, buildShipment } from '../factories/order';

import { mockBinary } from './binary';
import { ORDER_ID as PLACED_ORDER_ID } from './checkout';
import { paidOrders, placedOrder } from './session';
import type { MockResolver, MockResult } from './types';

/** Statuses that may be issued a new invoice (backend contract). */
const INVOICEABLE = new Set(['paid', 'packed', 'shipped', 'out_for_delivery', 'delivered']);

/** Orders with a parcel; the API answers 404 for the others. */
const SHIPPED = new Set(['shipped', 'out_for_delivery', 'delivered']);

function invoiceNumber(orderId: string) {
  let hash = 0;
  for (let i = 0; i < orderId.length; i++) hash = (hash * 31 + orderId.charCodeAt(i)) >>> 0;
  const serial = String((hash % 999999) + 1).padStart(6, '0');
  return `INV-${new Date().getUTCFullYear()}-${serial}`;
}

/**
 * `GET orders/{orderId}/invoice`: a PDF attachment for paid orders, 409
 * INVOICE_NOT_AVAILABLE for unpaid or cancelled ones, 404 for unknown orders.
 * Shared by the `/api/v1` route and the MSW handler.
 */
export function resolveOrderInvoice(orderId: string): MockResult {
  if (orderId === 'non-existent-order') {
    return { status: 404, error: { code: 'NOT_FOUND', message: 'order not found' } };
  }
  const order = buildOrderDetail(orderId);
  if (!INVOICEABLE.has(order.status)) {
    return {
      status: 409,
      error: {
        code: 'INVOICE_NOT_AVAILABLE',
        message: 'invoice is available once the order is paid',
      },
    };
  }
  const number = invoiceNumber(orderId);
  const pdf = buildInvoicePdf([
    `Invoice ${number}`,
    `Order ${order.orderNumber}`,
    `Customer: ${order.user.name}`,
    ...order.items.map((item) => `${item.qty} x ${item.productTitle} - Rp ${item.subtotal}`),
    `Total: Rp ${order.pricing.total}`,
  ]);
  return mockBinary(pdf, {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${number}.pdf"`,
    'Cache-Control': 'private, no-store',
  });
}

const INVOICE_PATH = /^orders\/([^/]+)\/invoice$/;

/**
 * Order history (`status`, `page`, `limit`), detail and
 * cancel (`Idempotency-Key` is accepted and ignored, as the API treats it as optional).
 */
export const resolveOrders: MockResolver = ({ path, method, searchParams, sessionId }) => {
  const invoice = method === 'GET' ? INVOICE_PATH.exec(path) : null;
  if (invoice) return resolveOrderInvoice(decodeURIComponent(invoice[1]));

  if (path === 'orders' && method === 'GET') {
    const status = searchParams.get('status');
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '20', 10);

    const all = buildOrderList();
    const filtered = status && status !== 'all' ? all.filter((o) => o.status === status) : all;
    const start = (page - 1) * limit;
    return {
      data: filtered.slice(start, start + limit),
      pagination: { page, perPage: limit, totalItems: filtered.length },
    };
  }

  const cancelMatch = /^orders\/([^/]+)\/cancel$/.exec(path);
  if (cancelMatch && method === 'POST') {
    if (cancelMatch[1] === 'non-existent-order') {
      return { status: 404, error: { code: 'NOT_FOUND', message: 'Order not found' } };
    }
    return { data: { status: 'cancelled' } };
  }

  const shipmentMatch = /^orders\/([^/]+)\/shipment$/.exec(path);
  if (shipmentMatch && method === 'GET') {
    const order = buildOrderDetail(shipmentMatch[1]);
    if (!SHIPPED.has(order.status)) {
      return { status: 404, error: { code: 'NOT_FOUND', message: 'shipment not found' } };
    }
    return { data: buildShipment(order.id) };
  }

  if (path.startsWith('orders/') && method === 'GET') {
    const orderId = path.split('/')[1];
    if (orderId === 'non-existent-order') {
      return { status: 404, error: { message: 'Order not found' } };
    }
    const detail = buildOrderDetail(orderId);
    const { pricing } = placedOrder(sessionId);
    if (orderId === PLACED_ORDER_ID && pricing) {
      const status = paidOrders(sessionId).has(orderId) ? 'paid' : 'pending_payment';
      return { data: { ...detail, status, total: pricing.total, pricing } };
    }
    return { data: detail };
  }
  return undefined;
};
