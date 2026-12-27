import * as z from 'zod';

/**
 * Keys under `cart.promo.validation` in the message catalogs. The schema carries these keys
 * as its error messages; `PromoField` translates them for display.
 */
export const PROMO_VALIDATION_KEYS = ['codeEmpty', 'codeTooLong'] as const;

export type PromoValidationKey = (typeof PROMO_VALIDATION_KEYS)[number];

export function isPromoValidationKey(value: unknown): value is PromoValidationKey {
  return (PROMO_VALIDATION_KEYS as readonly unknown[]).includes(value);
}

const promoMessage = (key: PromoValidationKey) => key;

export const promoApplyInputSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, promoMessage('codeEmpty'))
    .max(32, promoMessage('codeTooLong'))
    .transform((code) => code.toUpperCase()),
});

export type PromoApplyInput = z.infer<typeof promoApplyInputSchema>;

/** `POST /carts/{id}/apply-voucher`; the cart itself carries the code and new prices. */
export const applyVoucherResponseSchema = z.object({
  data: z.object({ discount: z.number() }),
});
