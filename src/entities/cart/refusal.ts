import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { ApiClientError } from '@/lib/api/errors';

/** Keys under `cart.refusal` and `checkout.fixCart` in the message catalogs. */
export type CartRefusalReason = 'stock' | 'sale' | 'unavailable';

export interface CartRefusal {
  reason: CartRefusalReason;
  /** The product, when the API names it. */
  product?: string;
  /** Its id, when that is all the API says. */
  productId?: string;
}

/** Messages of `internal/checkout` and `internal/cart`, which share the `BAD_REQUEST` code. */
const BAD_REQUEST_MESSAGES: [pattern: RegExp, reason: CartRefusalReason][] = [
  [/^insufficient stock for (?<product>.+)$/, 'stock'],
  [
    /^(?:requested quantity exceeds available stock|variant out of stock|product out of stock)/,
    'stock',
  ],
  [/^flash sale stock unavailable for (?<product>.+)$/, 'sale'],
  [/^flash sale (?:is no longer active|stock is unavailable)/, 'sale'],
  [/^product is not available/, 'unavailable'],
  [/^product (?<id>\S+) has no inventory variant/, 'unavailable'],
];

/** Which product the API no longer sells like this and why, or `null` for any other error. */
export function getCartRefusal(error: unknown): CartRefusal | null {
  if (!(error instanceof ApiClientError)) return null;
  const { code, message } = error;
  if (code === 'OUT_OF_STOCK') return { reason: 'stock' };
  if (code === 'PRODUCT_UNAVAILABLE') {
    return { reason: 'unavailable', product: /^(.+) is no longer available$/.exec(message)?.[1] };
  }
  if (code !== 'BAD_REQUEST') return null;
  for (const [pattern, reason] of BAD_REQUEST_MESSAGES) {
    const match = pattern.exec(message);
    if (match) return { reason, product: match.groups?.product, productId: match.groups?.id };
  }
  return null;
}

/**
 * Returns a function that explains a refusal by the product's name, or gives `null` for any other
 * error. `product` is the name when the API does not say it.
 */
export function useCartRefusalText(): (error: unknown, product?: string) => string | null {
  const t = useTranslations('cart.refusal');
  return useCallback(
    (error, product) => {
      const refusal = getCartRefusal(error);
      const name = refusal?.product ?? product;
      return refusal && name ? t(refusal.reason, { product: name }) : null;
    },
    [t],
  );
}
