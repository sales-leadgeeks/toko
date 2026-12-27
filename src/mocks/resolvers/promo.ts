import { defaultCart } from '../fixtures';

import { sessionValue } from './session';
import type { MockResolver, MockResult } from './types';

type Voucher = {
  /** Discount in rupiah on an eligible subtotal, before the cap. */
  discount: (subtotal: number) => number;
  minSpend?: number;
  expired?: boolean;
};

/** The route mock serves one fixed cart. */
const cartSubtotal = () =>
  defaultCart.items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);

const VOUCHERS: Record<string, Voucher> = {
  SAVE10: { discount: (subtotal) => Math.floor(subtotal / 10), minSpend: 100_000 },
  SHIPFREE: { discount: () => 15_000 },
  EXPIRED: { discount: () => 0, expired: true },
};

const badRequest = (reason: string): MockResult => ({
  status: 400,
  error: { code: 'BAD_REQUEST', message: `${reason}: invalid input` },
});

/**
 * Prices `code` for a cart subtotal, or answers why it is refused, with the
 * codes and messages of toko-api `internal/cart` (`evaluateVoucher`).
 */
export function evaluateVoucher(
  code: unknown,
  subtotal: number,
): { code: string; discount: number } | { refusal: MockResult } {
  const normalized = String(code ?? '').trim();
  if (!normalized) return { refusal: badRequest('voucher code required') };
  const voucher = VOUCHERS[normalized];
  if (!voucher) {
    return {
      refusal: {
        status: 400,
        error: { code: 'VOUCHER_INVALID', message: 'voucher tidak ditemukan' },
      },
    };
  }
  if (voucher.expired) return { refusal: badRequest('voucher expired') };
  if (subtotal < (voucher.minSpend ?? 0)) return { refusal: badRequest('minimum spend not met') };
  return { code: normalized, discount: Math.min(subtotal, voucher.discount(subtotal)) };
}

/**
 * The voucher applied to this session's cart. Like the backend, applying a code
 * attaches it to the cart until it is removed, so a cart refetch after
 * apply-voucher still carries `voucher` and `pricing.discount`. (Without this
 * the post-apply refetch wiped the promo in the checkout.)
 */
function sessionVoucher(sessionId: string) {
  return sessionValue('cartVoucher', sessionId, () => ({ code: null as string | null }));
}

export function appliedVoucher(sessionId: string): string | null {
  return sessionVoucher(sessionId).code;
}

/** A newly created cart starts without a voucher. */
export function clearAppliedVoucher(sessionId: string): void {
  sessionVoucher(sessionId).code = null;
}

/** The discount of the voucher on a cart: 0 once it stops applying, like the backend. */
export function voucherDiscount(code: string | null, subtotal: number): number {
  const result = code ? evaluateVoucher(code, subtotal) : null;
  return result && 'discount' in result ? result.discount : 0;
}

/** `POST carts/:id/apply-voucher` and `DELETE carts/:id/voucher`. */
export const resolveCartPromo: MockResolver = ({ path, method, body, sessionId }) => {
  if (path.endsWith('/apply-voucher') && method === 'POST') {
    const result = evaluateVoucher(body?.code, cartSubtotal());
    // A refused code leaves any voucher already on the cart in place.
    if ('refusal' in result) return result.refusal;
    sessionVoucher(sessionId).code = result.code;
    return { data: { discount: result.discount } };
  }
  if (path.endsWith('/voucher') && method === 'DELETE') {
    clearAppliedVoucher(sessionId);
    return { data: { voucher: null } };
  }
  return undefined;
};
