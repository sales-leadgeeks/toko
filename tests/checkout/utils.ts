import { HttpResponse, http } from 'msw';

import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

/** Orders at exactly the total of the last draft, as the API does when nothing changed. */
export function checkoutAtShownTotal(
  orderId: string,
  { delayMs = 0, onRequest = () => {} }: { delayMs?: number; onRequest?: () => void } = {},
) {
  let shownTotal = 0;
  server.events.on('response:mocked', ({ request, response }) => {
    if (!request.url.endsWith('/checkout/draft') || !response.ok) return;
    void response
      .clone()
      .json()
      .then((body: { data: { totals: { total: number } } }) => {
        shownTotal = body.data.totals.total;
      });
  });
  server.use(
    http.post(apiPath('/checkout'), async () => {
      onRequest();
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return HttpResponse.json(
        {
          data: { orderId, orderNumber: 'ORD-0001', status: 'pending_payment', total: shownTotal },
        },
        { status: 201 },
      );
    }),
  );
}

/** Accepts the removal of ordered lines without touching the cart all tests share. */
export function keepSharedCart() {
  const removed: string[] = [];
  server.use(
    http.delete(apiPath('/carts/:cartId/items/:itemId'), ({ params }) => {
      removed.push(String(params.itemId));
      return HttpResponse.json({ data: { id: params.cartId, items: [] } });
    }),
    http.delete(apiPath('/carts/:cartId/voucher'), () =>
      HttpResponse.json({ data: { voucher: null } }),
    ),
  );
  return removed;
}
