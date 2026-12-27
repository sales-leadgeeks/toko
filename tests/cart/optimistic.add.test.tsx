import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { HttpResponse, delay, http } from 'msw';
import React, { type ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { useAddToCartMutation, useCartQuery } from '@/entities/cart/hooks';
import { useProducts } from '@/entities/catalog/hooks';
import { queryKeys } from '@/lib/api/queryKeys';
import type { CartView } from '@/lib/api/schemas';
import { handlers } from '@/mocks/handlers';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';
import { useCartStore } from '@/stores/cart-store';

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

function withQueryClient(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe('cart optimistic add mutation', () => {
  it('updates the cache optimistically before the server responds', async () => {
    const queryClient = createQueryClient();
    const Wrapper = withQueryClient(queryClient);

    const { result: cartResult } = renderHook(() => useCartQuery(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(cartResult.current.data).toBeDefined();
    });

    const initialCart = cartResult.current.data as CartView;
    const initialCount = initialCart.itemCount;

    const { result: productsResult } = renderHook(() => useProducts(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(productsResult.current.data).toBeDefined();
    });

    const availableProduct = productsResult.current.data!.data.find(
      (product) => !initialCart.items.some((item) => item.productId === product.id),
    );

    expect(availableProduct).toBeDefined();

    const originalAddHandler = handlers.find(
      (handler) =>
        handler.info?.method === 'POST' && handler.info?.path === apiPath('/carts/:cartId/items'),
    );

    expect(originalAddHandler).toBeDefined();

    let resolveAdd!: () => void;
    const addBlocker = new Promise<void>((resolve) => {
      resolveAdd = resolve;
    });

    server.use(
      http.post(apiPath('/carts/:cartId/items'), async (...args) => {
        await addBlocker;
        return (originalAddHandler as any).resolver(...args);
      }),
    );

    const { result: mutationResult } = renderHook(() => useAddToCartMutation(), {
      wrapper: Wrapper,
    });

    act(() => {
      mutationResult.current.mutate({
        productId: availableProduct!.id,
        quantity: 1,
        name: availableProduct!.title,
        price: { amount: availableProduct!.price, currency: availableProduct!.currency },
        image: availableProduct!.images?.[0] ?? null,
        maxQuantity: availableProduct!.stock,
        cartId: initialCart.id,
      });
    });

    await waitFor(() => {
      const optimisticCart = queryClient.getQueryData<CartView>(queryKeys.cart());
      expect(optimisticCart?.itemCount).toBeGreaterThan(initialCount);
    });

    // Unblock the server response
    act(() => {
      resolveAdd();
    });

    await waitFor(() => {
      expect(mutationResult.current.isSuccess).toBe(true);
    });

    const finalCart = queryClient.getQueryData<CartView>(queryKeys.cart());
    expect(finalCart?.itemCount).toBeGreaterThan(initialCount);
  });

  it('rolls back the cache when the server returns an error', async () => {
    const queryClient = createQueryClient();
    const Wrapper = withQueryClient(queryClient);

    const { result: cartResult } = renderHook(() => useCartQuery(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(cartResult.current.data).toBeDefined();
    });

    const initialCart = cartResult.current.data as CartView;
    const initialCount = initialCart.itemCount;

    const { result: productsResult } = renderHook(() => useProducts(), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(productsResult.current.data).toBeDefined();
    });

    const fallbackProduct = productsResult.current.data!.data.find(
      (product) =>
        product.stock! > 0 && !initialCart.items.some((item) => item.productId === product.id),
    );

    expect(fallbackProduct).toBeDefined();

    let resolveError!: () => void;
    const errorBlocker = new Promise<void>((resolve) => {
      resolveError = resolve;
    });

    server.use(
      http.post(apiPath('/carts/:cartId/items'), async () => {
        await errorBlocker;
        return HttpResponse.json({ message: 'Request failed' }, { status: 500 });
      }),
    );

    const { result: mutationResult } = renderHook(() => useAddToCartMutation(), {
      wrapper: Wrapper,
    });

    act(() => {
      mutationResult.current.mutate({
        productId: fallbackProduct!.id,
        quantity: 1,
        name: fallbackProduct!.title,
        price: { amount: fallbackProduct!.price, currency: fallbackProduct!.currency },
        image: fallbackProduct!.images?.[0] ?? null,
        maxQuantity: fallbackProduct!.stock,
        cartId: initialCart.id,
      });
    });

    await waitFor(() => {
      const optimisticCart = queryClient.getQueryData<CartView>(queryKeys.cart());
      expect(optimisticCart?.itemCount).toBeGreaterThan(initialCount);
    });

    // Unblock server with error
    act(() => {
      resolveError();
    });

    await waitFor(() => {
      expect(mutationResult.current.isError).toBe(true);
    });

    const revertedCart = queryClient.getQueryData<CartView>(queryKeys.cart());
    expect(revertedCart?.itemCount).toBe(initialCount);
  });

  describe('without a usable cart', () => {
    const variables = {
      productId: 'p-1',
      quantity: 1,
      name: 'Kaos',
      price: { amount: 50000, currency: 'IDR' },
    };
    const apiCart = (id: string) => ({
      data: {
        id,
        anonId: 'anon-new',
        voucher: null,
        currency: 'IDR',
        items: [
          {
            id: 'line-1',
            productId: 'p-1',
            title: 'Kaos',
            slug: 'kaos',
            qty: 1,
            unitPrice: 50000,
            subtotal: 50000,
          },
        ],
        pricing: { subtotal: 50000, discount: 0, tax: 5500, shipping: 0, total: 55500 },
      },
    });

    function trackRequests(goneCartId?: string) {
      const requests: string[] = [];
      server.use(
        http.post(apiPath('/carts'), () => {
          requests.push('create');
          return HttpResponse.json(
            { data: { cartId: 'cart-new', anonId: 'anon-new', voucher: null } },
            { status: 201 },
          );
        }),
        http.get(apiPath('/carts/:cartId'), ({ params }) =>
          params.cartId === goneCartId
            ? HttpResponse.json(
                { error: { code: 'NOT_FOUND', message: 'cart not found' } },
                { status: 404 },
              )
            : HttpResponse.json(apiCart(String(params.cartId))),
        ),
        http.post(apiPath('/carts/:cartId/items'), ({ params }) => {
          requests.push(`add:${String(params.cartId)}`);
          return params.cartId === goneCartId
            ? HttpResponse.json({ error: { code: 'INTERNAL', message: 'fk' } }, { status: 500 })
            : HttpResponse.json(apiCart(String(params.cartId)));
        }),
      );
      return requests;
    }

    afterEach(() => useCartStore.setState({ cartId: null, anonId: null }));

    it('creates one cart when there is none, for example right after an order', async () => {
      useCartStore.setState({ cartId: null, anonId: null });
      const requests = trackRequests();
      const { result } = renderHook(() => useAddToCartMutation(), {
        wrapper: withQueryClient(createQueryClient()),
      });

      await act(() => result.current.mutateAsync(variables));

      expect(requests).toEqual(['create', 'add:cart-new']);
      expect(useCartStore.getState().cartId).toBe('cart-new');
    });

    it('keeps the cart when adding fails for another reason', async () => {
      useCartStore.setState({ cartId: 'cart-1', anonId: 'anon-old' });
      const requests = trackRequests();
      server.use(
        http.post(apiPath('/carts/:cartId/items'), () =>
          HttpResponse.json({ error: { code: 'INTERNAL', message: 'boom' } }, { status: 500 }),
        ),
      );
      const { result } = renderHook(() => useAddToCartMutation(), {
        wrapper: withQueryClient(createQueryClient()),
      });

      await act(async () => {
        await expect(
          result.current.mutateAsync({ ...variables, cartId: 'cart-1' }),
        ).rejects.toThrow('boom');
      });

      expect(requests).toEqual([]);
      expect(useCartStore.getState().cartId).toBe('cart-1');
    });

    it('replaces a stored cart that the API no longer has', async () => {
      useCartStore.setState({ cartId: 'cart-expired', anonId: 'anon-old' });
      const requests = trackRequests('cart-expired');
      const { result } = renderHook(() => useAddToCartMutation(), {
        wrapper: withQueryClient(createQueryClient()),
      });

      await act(() => result.current.mutateAsync({ ...variables, cartId: 'cart-expired' }));

      expect(requests).toEqual(['add:cart-expired', 'create', 'add:cart-new']);
      expect(useCartStore.getState().cartId).toBe('cart-new');
    });
  });

  it('adds a product without variants, whose variant id is null', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(apiPath('/carts/:cartId/items'), async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({
          data: { id: 'cart-1', items: [], pricing: { subtotal: 0 }, currency: 'IDR' },
        });
      }),
    );
    const { result } = renderHook(() => useAddToCartMutation(), {
      wrapper: withQueryClient(createQueryClient()),
    });

    await act(async () => {
      await result.current.mutateAsync({
        productId: 'p1',
        variantId: null,
        quantity: 1,
        name: 'Buku',
        price: { amount: 1000, currency: 'IDR' },
        cartId: 'cart-1',
      });
    });

    expect(bodies).toEqual([expect.objectContaining({ productId: 'p1', qty: 1 })]);
  });

  it('does not use an expired cart again, whose old lines the API would bring back', async () => {
    useCartStore.setState({ cartId: 'cart-old', anonId: null });
    const posted: string[] = [];
    server.use(
      http.get(apiPath('/carts/cart-old'), () =>
        HttpResponse.json(
          { error: { code: 'NOT_FOUND', message: 'cart expired' } },
          { status: 404 },
        ),
      ),
      http.post(apiPath('/carts'), () =>
        HttpResponse.json({ data: { cartId: 'cart-new', anonId: 'anon-new' } }, { status: 201 }),
      ),
      http.post(apiPath('/carts/:cartId/items'), ({ params }) => {
        posted.push(String(params.cartId));
        return HttpResponse.json({
          data: { id: params.cartId, items: [], pricing: { subtotal: 0 }, currency: 'IDR' },
        });
      }),
    );
    const { result } = renderHook(
      () => ({ cart: useCartQuery('cart-old'), add: useAddToCartMutation() }),
      { wrapper: withQueryClient(createQueryClient()) },
    );
    await waitFor(() => expect(result.current.cart.data?.items).toEqual([]));

    await act(async () => {
      await result.current.add.mutateAsync({
        productId: 'p1',
        variantId: null,
        quantity: 1,
        name: 'Buku',
        price: { amount: 1000, currency: 'IDR' },
      });
    });

    expect(posted).toEqual(['cart-new']);
  });

  it('accepts a photo address that is not a full URL', async () => {
    server.use(
      http.post(apiPath('/carts/:cartId/items'), () =>
        HttpResponse.json({
          data: {
            id: 'cart-1',
            items: [
              {
                id: 'i1',
                productId: 'p1',
                title: 'Buku',
                slug: 'buku',
                qty: 1,
                unitPrice: 1000,
                subtotal: 1000,
                imageUrl: '/images/buku.jpg',
              },
            ],
            pricing: { subtotal: 1000 },
            currency: 'IDR',
          },
        }),
      ),
    );
    const { result } = renderHook(() => useAddToCartMutation(), {
      wrapper: withQueryClient(createQueryClient()),
    });
    let cart: Awaited<ReturnType<typeof result.current.mutateAsync>> | undefined;
    await act(async () => {
      cart = await result.current.mutateAsync({
        productId: 'p1',
        variantId: null,
        quantity: 1,
        name: 'Buku',
        price: { amount: 1000, currency: 'IDR' },
        cartId: 'cart-1',
      });
    });
    expect(cart?.items[0]).toMatchObject({ name: 'Buku', image: '/images/buku.jpg' });
  });

  it('shows no invented cart when the first item is refused before the cart was loaded', async () => {
    server.use(
      http.get(apiPath('/carts/cart-1'), () => HttpResponse.json({}, { status: 503 })),
      http.post(apiPath('/carts/cart-1/items'), () => HttpResponse.json({}, { status: 503 })),
    );
    const { result } = renderHook(
      () => ({ cart: useCartQuery('cart-1'), add: useAddToCartMutation() }),
      { wrapper: withQueryClient(createQueryClient()) },
    );
    await waitFor(() => expect(result.current.cart.isError).toBe(true));

    await act(async () => {
      await result.current.add
        .mutateAsync({
          productId: 'p1',
          variantId: null,
          quantity: 1,
          name: 'Buku',
          price: { amount: 1000, currency: 'IDR' },
          cartId: 'cart-1',
        })
        .catch(() => undefined);
    });

    await waitFor(() => expect(result.current.cart.isError).toBe(true));
    expect(result.current.cart.data).toBeUndefined();
  });
});
