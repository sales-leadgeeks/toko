import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import { findPlacedOrder } from '@/app/(storefront)/checkout/_lib/submit';
import { setAccessToken } from '@/lib/api/apiClient';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const order = (overrides = {}) => ({
  id: 'o1',
  orderNumber: 'ORD-1',
  status: 'PENDING_PAYMENT',
  total: 115_000,
  currency: 'IDR',
  createdAt: minutesAgo(1),
  ...overrides,
});
const answer = (data: unknown) =>
  server.use(http.get(apiPath('/orders'), () => HttpResponse.json({ data })));

// The cart is emptied for the order that is found, so a wrong match would lose items.
describe('the order of a checkout whose answer got lost', () => {
  beforeEach(() => setAccessToken('token'));

  it('is the newest unpaid one with the same total', async () => {
    answer([order()]);
    expect(await findPlacedOrder(115_000)).toMatchObject({ orderId: 'o1', orderNumber: 'ORD-1' });
  });

  it.each([
    ['another total', [order({ total: 99_000 })]],
    ['a paid order', [order({ status: 'PAID' })]],
    ['an order from earlier', [order({ createdAt: minutesAgo(60) })]],
    ['no orders', null],
  ])('is not guessed from %s', async (_case, orders) => {
    answer(orders);
    expect(await findPlacedOrder(115_000)).toBeNull();
  });
});
