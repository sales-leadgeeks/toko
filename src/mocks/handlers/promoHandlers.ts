import { http } from 'msw';

import { evaluateVoucher } from '../resolvers/promo';
import { apiPath, mockResultResponse, type MockCart } from '../utils';

const cartMock = () => (globalThis as { __tokoCartMock?: MockCart }).__tokoCartMock;

/** Same voucher rules as the `/api/v1` route, applied to MSW's own stateful cart. */
export const promoHandlers = [
  http.post(apiPath('/carts/:cartId/apply-voucher'), async ({ request }) => {
    const body = (await request.json()) as { code?: string };
    const cart = cartMock();
    const result = evaluateVoucher(body?.code, cart?.subtotal.amount ?? 0);
    if ('refusal' in result) return mockResultResponse(result.refusal);
    if (cart) {
      cart.voucher = result.code;
      cart.discount = result.discount;
    }
    return mockResultResponse({ data: { discount: result.discount } });
  }),
  http.delete(apiPath('/carts/:cartId/voucher'), () => {
    const cart = cartMock();
    if (cart) {
      cart.voucher = null;
      cart.discount = 0;
    }
    return mockResultResponse({ data: { voucher: null } });
  }),
];
