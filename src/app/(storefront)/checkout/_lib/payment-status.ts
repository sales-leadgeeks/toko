import type { useTranslations } from 'next-intl';

type CheckoutTranslator = ReturnType<typeof useTranslations<'checkout'>>;

/** Words for a payment status from the API (`EXPIRED`, ...), or `undefined` for anything else. */
export function paymentOutcomeLabel(
  t: CheckoutTranslator,
  status: string | null | undefined,
): string | undefined {
  const key = `paymentStatus.${(status ?? '').toLowerCase()}`;
  return status && t.has(key as never) ? t(key as never) : undefined;
}

/** The order a page was opened for. The payment provider names it `order_id` on the way back. */
export function getOrderIdParam(params: Pick<URLSearchParams, 'get'>): string {
  return params.get('orderId') ?? params.get('order_id') ?? '';
}
