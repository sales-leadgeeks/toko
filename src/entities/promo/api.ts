import { promoApplyInputSchema, promoResultSchema } from './schemas';

import { apiClient } from '@/lib/api/apiClient';

function assertCartId(cartId: string | undefined): asserts cartId is string {
  if (!cartId) {
    throw new Error('cartId is required for promo operations');
  }
}

const cartPath = (cartId: string) => `/carts/${encodeURIComponent(cartId)}`;

export async function validatePromo(cartId: string | undefined, code: string) {
  assertCartId(cartId);
  const payload = promoApplyInputSchema.parse({ code });
  return apiClient(`${cartPath(cartId)}/apply-voucher`, {
    method: 'POST',
    body: JSON.stringify(payload),
    schema: promoResultSchema,
  });
}

export async function applyPromo(cartId: string | undefined, code: string) {
  assertCartId(cartId);
  const payload = promoApplyInputSchema.parse({ code });
  return apiClient(`${cartPath(cartId)}/apply-voucher`, {
    method: 'POST',
    body: JSON.stringify(payload),
    schema: promoResultSchema,
  });
}

export async function removePromo(cartId: string | undefined) {
  assertCartId(cartId);
  return apiClient(`${cartPath(cartId)}/voucher`, {
    method: 'DELETE',
    schema: promoResultSchema,
  });
}
