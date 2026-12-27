import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { useSubscribeAlertMutation } from '@/entities/alerts/hooks';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const ALERT = {
  id: 'a1',
  productId: 'p1',
  variantId: null,
  type: 'BACK_IN_STOCK',
  priceAtSubscribe: null,
  status: 'active',
  notifiedAt: null,
  createdAt: '2026-12-27T00:00:00Z',
  product: { title: 'Kaos', slug: 'kaos', thumbnail: null, price: 1, inStock: false },
};

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

// With product alerts off the API marks an alert as sent without sending anything.
describe('asking for a product alert', () => {
  it.each([
    [true, []],
    [
      false,
      [
        {
          enabled: true,
          types: { order_update: false, promo_updates: false, stock_updates: true },
        },
      ],
    ],
  ])('keeps the choices and turns alerts on when they are %s', async (isOn, expected) => {
    const updates: unknown[] = [];
    server.use(
      http.post(apiPath('/alerts'), () => HttpResponse.json({ data: ALERT })),
      http.get(apiPath('/push/preferences'), () =>
        HttpResponse.json({
          enabled: true,
          types: { order_update: false, promo_updates: false, stock_updates: isOn },
        }),
      ),
      http.patch(apiPath('/push/preferences'), async ({ request }) => {
        const body = (await request.json()) as object;
        updates.push(body);
        return HttpResponse.json(body);
      }),
    );
    const { result } = renderHook(() => useSubscribeAlertMutation(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ productId: 'p1', type: 'BACK_IN_STOCK' });
    });
    expect(updates).toEqual(expected);
  });
});
