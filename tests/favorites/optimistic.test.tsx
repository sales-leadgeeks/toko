import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { HttpResponse, delay, http } from 'msw';
import React, { type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useFavoritesQuery, useToggleFavoriteMutation } from '@/entities/favorites/hooks';
import { getFavoritesQueryKey } from '@/entities/favorites/keys';
import { readGuestFavorites, writeGuestFavorites } from '@/entities/favorites/storage';
import type { FavoriteItem, FavoriteProduct } from '@/entities/favorites/types';
import { setAccessToken } from '@/lib/api/apiClient';
import { mockFavorites } from '@/mocks/handlers.favorites';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const auth = vi.hoisted(() => ({
  value: null as null | {
    isAuthenticated: boolean;
    isLoading: boolean;
    user: { id: string } | null;
  },
}));

vi.mock('@/components/providers/AuthProvider', () => ({ useOptionalAuth: () => auth.value }));

const SIGNED_IN = { isAuthenticated: true, isLoading: false, user: { id: 'user-1' } };
const SIGNED_OUT = { isAuthenticated: false, isLoading: false, user: null };

const chair: FavoriteProduct = {
  productId: 'product-chair',
  productName: 'Kursi Kayu',
  productSlug: 'kursi-kayu',
  price: 250000,
};

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return {
    queryClient,
    ...renderHook(() => ({ query: useFavoritesQuery(), toggle: useToggleFavoriteMutation() }), {
      wrapper,
    }),
  };
}

const ids = (items: FavoriteItem[] | undefined) => items?.map((item) => item.productId);

beforeEach(() => {
  setAccessToken('mock-access-token');
  localStorage.removeItem('toko:favorites:guest');
  mockFavorites.length = 0;
  auth.value = SIGNED_IN;
});

describe('favorites of a signed-in customer', () => {
  it('releases both products when two are toggled at the same time', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.query.data).toEqual([]));
    server.use(
      http.post(apiPath('/favorites'), async () => {
        await delay(30);
        return HttpResponse.json({ favorited: true });
      }),
    );
    const table = { ...chair, productId: 'product-table' };

    act(() => {
      result.current.toggle.toggle(chair, true);
      result.current.toggle.toggle(table, true);
    });
    expect(result.current.toggle.isProductInFlight(chair.productId)).toBe(true);

    await waitFor(() =>
      expect(result.current.toggle.isProductInFlight(table.productId)).toBe(false),
    );
    await waitFor(() =>
      expect(result.current.toggle.isProductInFlight(chair.productId)).toBe(false),
    );
  });

  it('shows a new favorite before the server answers, then keeps it', async () => {
    const { result, queryClient } = setup();
    await waitFor(() => expect(result.current.query.data).toEqual([]));
    server.use(
      http.post(apiPath('/favorites'), async () => {
        await delay(50);
        mockFavorites.push({ ...chair, createdAt: new Date().toISOString() });
        return HttpResponse.json({ favorited: true });
      }),
    );

    await act(async () => result.current.toggle.toggle(chair, true));

    expect(ids(queryClient.getQueryData(getFavoritesQueryKey('user-1')))).toEqual([
      chair.productId,
    ]);
    await waitFor(() => expect(result.current.toggle.isSuccess).toBe(true));
    expect(ids(result.current.query.data)).toEqual([chair.productId]);
  });

  it('removes a favorite', async () => {
    mockFavorites.push({ ...chair, createdAt: new Date().toISOString() });
    const { result } = setup();
    await waitFor(() => expect(ids(result.current.query.data)).toEqual([chair.productId]));

    await act(async () => result.current.toggle.toggle(chair, false));

    await waitFor(() => expect(result.current.query.data).toEqual([]));
    expect(mockFavorites).toHaveLength(0);
  });

  it('puts the list back when the server refuses', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.query.data).toEqual([]));
    server.use(
      http.post(apiPath('/favorites'), () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'nope' } }, { status: 500 }),
      ),
    );

    await act(async () => result.current.toggle.toggle(chair, true));

    await waitFor(() => expect(result.current.toggle.isError).toBe(true));
    await waitFor(() => expect(result.current.query.data).toEqual([]));
  });
});

describe('favorites of a guest', () => {
  beforeEach(() => {
    auth.value = SIGNED_OUT;
  });

  it('keeps them on this device without calling the API', async () => {
    const requests: string[] = [];
    server.use(
      http.all(apiPath('/favorites'), ({ request }) => {
        requests.push(request.method);
        return HttpResponse.json({}, { status: 401 });
      }),
    );
    const { result } = setup();
    await waitFor(() => expect(result.current.query.data).toEqual([]));

    await act(async () => result.current.toggle.toggle(chair, true));

    await waitFor(() => expect(result.current.query.data).toMatchObject([chair]));
    expect(readGuestFavorites()).toMatchObject([chair]);

    await act(async () => result.current.toggle.toggle(chair, false));
    await waitFor(() => expect(result.current.query.data).toEqual([]));
    expect(requests).toEqual([]);
  });

  it('moves them into the account at sign-in without undoing one already there', async () => {
    const lamp = {
      ...chair,
      productId: 'product-lamp',
      productSlug: 'lampu',
      productName: 'Lampu',
    };
    const createdAt = '2026-10-01T00:00:00Z';
    writeGuestFavorites([
      { ...chair, createdAt },
      { ...lamp, createdAt },
    ]);
    // POST /favorites toggles: sending the chair again would remove it from the account.
    mockFavorites.push({ ...chair, createdAt });
    auth.value = SIGNED_IN;

    const { result } = setup();

    await waitFor(() =>
      expect(ids(result.current.query.data)?.sort()).toEqual([chair.productId, lamp.productId]),
    );
    expect(readGuestFavorites()).toEqual([]);
  });

  it('keeps them all when two tabs notice the sign-in together', async () => {
    let last: Promise<unknown> = Promise.resolve();
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        request: (_name: string, task: () => Promise<unknown>) => {
          const run = last.then(task);
          last = run.catch(() => undefined);
          return run;
        },
      },
    });
    const products = ['a', 'b', 'c'].map((id) => ({ ...chair, productId: id, productSlug: id }));
    const createdAt = '2026-10-01T00:00:00Z';
    writeGuestFavorites(products.map((product) => ({ ...product, createdAt })));
    // Like the API: a second request for the same product takes it off the list again.
    server.use(
      http.post(apiPath('/favorites'), async ({ request }) => {
        const { productId } = (await request.json()) as { productId: string };
        await delay(5);
        const index = mockFavorites.findIndex((item) => item.productId === productId);
        if (index >= 0) mockFavorites.splice(index, 1);
        else mockFavorites.push({ ...products.find((p) => p.productId === productId)!, createdAt });
        return HttpResponse.json({ favorited: index < 0 });
      }),
    );
    auth.value = SIGNED_IN;

    const [tabA, tabB] = [setup(), setup()];

    for (const tab of [tabA, tabB]) {
      await waitFor(() =>
        expect(ids(tab.result.current.query.data)?.sort()).toEqual(['a', 'b', 'c']),
      );
    }
    expect(ids(mockFavorites)?.sort()).toEqual(['a', 'b', 'c']);
    expect(readGuestFavorites()).toEqual([]);
    delete (navigator as { locks?: unknown }).locks;
  });
});
