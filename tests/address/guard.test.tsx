import { act, renderHook, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { createQueryClient, withQueryClient } from './utils';

import {
  useDeleteAddressMutation,
  useSetDefaultAddressMutation,
  useUpdateAddressMutation,
} from '@/entities/address/hooks';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

/** Answers of the API for one address each, a moment later. */
function serveAddresses() {
  server.use(
    http.patch(apiPath('/users/me/addresses/:id'), async ({ params }) => {
      await delay(20);
      return HttpResponse.json({ data: { id: params.id } });
    }),
    http.delete(apiPath('/users/me/addresses/:id'), async () => {
      await delay(20);
      return new HttpResponse(null, { status: 204 });
    }),
  );
}

describe('two addresses changed at the same time', () => {
  it.each([
    [
      'updated',
      () => {
        const { mutate, isGuardActive } = useUpdateAddressMutation('user-1');
        return { run: (id: string) => mutate({ id, input: { city: 'Medan' } }), isGuardActive };
      },
    ],
    [
      'deleted',
      () => {
        const { mutate, isGuardActive } = useDeleteAddressMutation('user-1');
        return { run: (id: string) => mutate(id), isGuardActive };
      },
    ],
    [
      'made the default',
      () => {
        const { mutate, isGuardActive } = useSetDefaultAddressMutation('user-1');
        return { run: (id: string) => mutate(id), isGuardActive };
      },
    ],
  ])('can both be changed again after being %s', async (_name, useAction) => {
    serveAddresses();
    const { result } = renderHook(useAction, { wrapper: withQueryClient(createQueryClient()) });

    act(() => {
      result.current.run('a1');
      result.current.run('a2');
    });
    expect(result.current.isGuardActive('a1')).toBe(true);

    await waitFor(() => expect(result.current.isGuardActive('a2')).toBe(false));
    await waitFor(() => expect(result.current.isGuardActive('a1')).toBe(false));
  });
});
