import { ApiClientError } from '@/lib/api/apiClient';

/** Keys under `cart.promo.errors` in the message catalogs. */
export type VoucherErrorKey =
  | 'invalid'
  | 'expired'
  | 'notActive'
  | 'usageExceeded'
  | 'notApplicable'
  | 'minSpend';

const CODES: Record<string, VoucherErrorKey> = {
  VOUCHER_INVALID: 'invalid',
  VOUCHER_NOT_APPLICABLE: 'notApplicable',
  VOUCHER_USAGE_EXCEEDED: 'usageExceeded',
};

/** Messages of `internal/cart` for refusals that still share the `BAD_REQUEST` code. */
const BAD_REQUEST_MESSAGES: [prefix: string, key: VoucherErrorKey][] = [
  ['voucher expired', 'expired'],
  ['voucher not active', 'notActive'],
  ['voucher usage exceeded', 'usageExceeded'],
  ['voucher not applicable', 'notApplicable'],
  ['minimum spend not met', 'minSpend'],
];

/** Why the API refused a voucher, or `null` when the error is about something else. */
export function getVoucherErrorKey(error: unknown): VoucherErrorKey | null {
  if (!(error instanceof ApiClientError)) return null;
  if (error.code === 'BAD_REQUEST') {
    return BAD_REQUEST_MESSAGES.find(([prefix]) => error.message.startsWith(prefix))?.[1] ?? null;
  }
  return CODES[error.code] ?? null;
}
