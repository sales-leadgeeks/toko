import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { useCancelOrderMutation } from '@/entities/orders/api/hooks';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

// The first attempt cancelled the order, its answer got lost, and the API refuses the second one.
describe('cancelling an order again', () => {
  it.each([
    ['cancelled', true],
    ['paid', false],
  ])('when it is %s, succeeds: %s', async (status, succeeds) => {
    server.use(
      http.post(apiPath('/orders/o1/cancel'), () =>
        HttpResponse.json(
          { error: { code: 'INVALID_STATE', message: 'only pending orders can be canceled' } },
          { status: 400 },
        ),
      ),
      http.get(apiPath('/orders/o1'), () => HttpResponse.json({ data: { id: 'o1', status } })),
    );
    const { result } = renderHook(() => useCancelOrderMutation('o1'), { wrapper });
    let outcome = false;
    await act(async () => {
      outcome = await result.current.mutateAsync().then(
        () => true,
        () => false,
      );
    });
    expect(outcome).toBe(succeeds);
  });
});
