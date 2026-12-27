import { applyVoucherResponseSchema } from './schemas';

import { apiClient } from '@/lib/api/apiClient';

const cartPath = (cartId: string) => `/carts/${encodeURIComponent(cartId)}`;

export async function applyPromo(cartId: string, code: string): Promise<{ discount: number }> {
  const response = await apiClient(`${cartPath(cartId)}/apply-voucher`, {
    method: 'POST',
    body: JSON.stringify({ code }),
    schema: applyVoucherResponseSchema,
    requiresAuth: true,
  });
  return response.data;
}

export async function removePromo(cartId: string): Promise<void> {
  await apiClient(`${cartPath(cartId)}/voucher`, { method: 'DELETE', requiresAuth: true });
}
