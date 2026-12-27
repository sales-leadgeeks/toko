import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useOrderQuery } from '@/entities/orders/api/hooks';
import { defaultQueryOptions } from '@/lib/query/default-options';
import { buildOrderDetail } from '@/mocks/factories/order';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

function setup(initialStatus: string) {
  const order = { status: initialStatus, requests: 0 };
  server.use(
    http.get(apiPath('/orders/:orderId'), ({ params }) => {
      order.requests += 1;
      return HttpResponse.json({
        data: { ...buildOrderDetail(String(params.orderId)), status: order.status },
      });
    }),
  );
  const client = new QueryClient({ defaultOptions: defaultQueryOptions });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { order, ...renderHook(() => useOrderQuery('order-1'), { wrapper }) };
}

async function returnToTab() {
  await act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

describe('an order on screen', () => {
  afterEach(() => {
    focusManager.setFocused(undefined);
    vi.useRealTimers();
  });

  it('is read again when the shopper returns from paying, and then left alone', async () => {
    const { order, result } = setup('pending_payment');
    await waitFor(() => expect(result.current.data?.status).toBe('pending_payment'));

    order.status = 'paid';
    await returnToTab();
    await waitFor(() => expect(result.current.data?.status).toBe('paid'));
    expect(order.requests).toBe(2);

    await returnToTab();
    expect(order.requests).toBe(2);
  });

  it('is read regularly only while it is unpaid', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { order, result } = setup('pending_payment');
    await waitFor(() => expect(result.current.data?.status).toBe('pending_payment'));

    order.status = 'cancelled';
    await act(() => vi.advanceTimersByTimeAsync(31_000));
    await waitFor(() => expect(result.current.data?.status).toBe('cancelled'));

    const { requests } = order;
    await act(() => vi.advanceTimersByTimeAsync(120_000));
    expect(order.requests).toBe(requests);
  });
});
