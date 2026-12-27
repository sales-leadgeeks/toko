import type { Route } from 'next';
import type { useRouter } from 'next/navigation';

import type { CheckoutPayload, CheckoutResponse, OrderDraft } from '@/entities/checkout/api/hooks';
import { CheckoutResponseSchema } from '@/entities/checkout/schemas';
import { ordersApi } from '@/lib/api/services/orders';
import type { PaymentMethod } from '@/lib/api/types';

type CheckoutRouter = Pick<ReturnType<typeof useRouter>, 'push' | 'replace'>;

type CheckoutResult = { order: CheckoutResponse } | { order: null; error: unknown };

export function getReviewRoute(orderId: string): Route {
  return `/checkout/review?orderId=${encodeURIComponent(orderId)}` as Route;
}

/**
 * Places the order. `shippingCost` is the cost the server quoted in `draft`, sent only as an
 * assertion: if the rate changed since, the API refuses with 409 `SHIPPING_COST_CHANGED` and
 * nothing is ordered. Returns the error so the page can react to its code (re-quote, retry). A 401
 * sends a guest to sign in and back; for an expired session AuthProvider asks for the password on
 * this page instead.
 */
export async function submitCheckout({
  mutateAsync,
  router,
  addressId,
  draft,
  paymentMethod,
  notes,
  isSignedIn,
}: {
  mutateAsync: (payload: CheckoutPayload) => Promise<CheckoutResponse>;
  router: CheckoutRouter;
  addressId: string;
  draft: OrderDraft;
  paymentMethod: PaymentMethod;
  notes: string;
  isSignedIn: boolean;
}): Promise<CheckoutResult> {
  try {
    const order = await mutateAsync({
      cartId: draft.cartId,
      shippingAddressId: addressId,
      shippingService: draft.shippingOption.id,
      shippingCost: draft.shippingOption.cost,
      paymentMethod,
      notes: notes.trim() || undefined,
    });
    return { order };
  } catch (error: any) {
    // The toast and inline message come from the mutation state.
    console.error('Checkout error', error);
    const isUnauthorized = error?.status === 401 || error?.code === 'UNAUTHORIZED';
    if (isUnauthorized && !isSignedIn) {
      router.push('/login?redirect=/checkout');
    }
    return { order: null, error };
  }
}

const RECENT_MS = 15 * 60_000;

/**
 * The order an earlier attempt created without its answer arriving: the newest one, when it is
 * unpaid, recent and has the total that was shown. The API does not name it yet (REQ-035).
 */
export async function findPlacedOrder(total: number): Promise<CheckoutResponse | null> {
  try {
    const { data } = await ordersApi.getOrders(1, 1);
    const order = data?.[0];
    if (!order || order.total !== total || order.status.toLowerCase() !== 'pending_payment') {
      return null;
    }
    const isRecent = Math.abs(Date.now() - Date.parse(order.createdAt)) < RECENT_MS;
    return isRecent ? CheckoutResponseSchema.parse({ ...order, orderId: order.id }) : null;
  } catch {
    return null;
  }
}

/** Leaves for the payment provider, or for the review page when it gave no address. */
export function goToPayment(router: CheckoutRouter, order: CheckoutResponse) {
  if (order.paymentUrl) {
    // The back button then opens this order instead of a checkout whose cart is gone.
    window.history.replaceState(null, '', getReviewRoute(order.orderId));
    window.location.href = order.paymentUrl;
  } else {
    router.replace(getReviewRoute(order.orderId));
  }
}
