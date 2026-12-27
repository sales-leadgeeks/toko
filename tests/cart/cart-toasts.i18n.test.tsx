import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient, createTestCart, seedCart } from '../promo/utils';
import { TEST_MESSAGES } from '../utils/next-intl-mock';
import { renderWithIntl } from '../utils/renderWithIntl';

import {
  useAddToCartMutation,
  useRemoveCartItemMutation,
  useUpdateCartItemMutation,
} from '@/entities/cart/hooks';
import { PromoField } from '@/entities/promo/ui/PromoField';
import { FORMATS, TIME_ZONE } from '@/i18n/formats';
import type { CartView } from '@/lib/api/schemas';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const toast = vi.hoisted(() => vi.fn());

vi.mock('@/shared/ui/toast', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/ui/toast')>();
  return { ...actual, useToast: () => ({ ...actual.useToast(), toast }) };
});

function englishWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider
        locale="en"
        messages={TEST_MESSAGES.en}
        timeZone={TIME_ZONE}
        formats={FORMATS}
      >
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    );
  };
}

function cartWithItem(): CartView {
  return {
    ...createTestCart('cart-i18n'),
    items: [
      {
        id: 'item-1',
        productId: 'p1',
        variantId: null,
        name: 'Oak Chair',
        quantity: 1,
        price: { amount: 100000, currency: 'IDR' },
        image: null,
        maxQuantity: 5,
      },
    ],
    itemCount: 1,
  } as CartView;
}

beforeEach(() => {
  toast.mockClear();
});

describe('cart mutation toasts in English', () => {
  it('reports a failed removal', async () => {
    server.use(
      http.delete(apiPath('/carts/:cartId/items/:itemId'), () =>
        HttpResponse.json({ message: 'Unable to delete' }, { status: 500 }),
      ),
    );
    const client = createQueryClient();
    const cart = cartWithItem();
    seedCart(client, cart);

    const { result } = renderHook(() => useRemoveCartItemMutation(), {
      wrapper: englishWrapper(client),
    });
    await act(async () => {
      await result.current.mutateAsync({ itemId: 'item-1', cartId: cart.id }).catch(() => {});
    });

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Failed to remove item', variant: 'destructive' }),
      ),
    );
  });

  it('reports a failed quantity update', async () => {
    server.use(
      http.patch(apiPath('/carts/:cartId/items/:itemId'), () =>
        HttpResponse.json({ message: 'Nope' }, { status: 500 }),
      ),
    );
    const client = createQueryClient();
    const cart = cartWithItem();
    seedCart(client, cart);

    const { result } = renderHook(() => useUpdateCartItemMutation(), {
      wrapper: englishWrapper(client),
    });
    await act(async () => {
      await result.current
        .mutateAsync({ itemId: 'item-1', quantity: 2, cartId: cart.id })
        .catch(() => {});
    });

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Failed to update quantity' }),
      ),
    );
  });
});

describe('a product the API refuses', () => {
  // `internal/cart` answers all of these with BAD_REQUEST and ends them with its error's name.
  it.each([
    ['requested quantity exceeds available stock: invalid input', 'There is not enough stock'],
    ['variant out of stock: invalid input', 'There is not enough stock'],
    ['product out of stock: invalid input', 'There is not enough stock'],
    ['flash sale is no longer active: invalid input', 'The flash sale of'],
    ['flash sale stock is unavailable: invalid input', 'The flash sale of'],
    ['product is not available: invalid input', 'Oak Chair is no longer sold'],
  ])('says why: %s', async (message, text) => {
    const refusal = () =>
      HttpResponse.json({ error: { code: 'BAD_REQUEST', message } }, { status: 400 });
    server.use(
      http.post(apiPath('/carts/:cartId/items'), refusal),
      http.patch(apiPath('/carts/:cartId/items/:itemId'), refusal),
    );
    const client = createQueryClient();
    const cart = cartWithItem();
    seedCart(client, cart);
    const { result } = renderHook(
      () => ({ add: useAddToCartMutation(), update: useUpdateCartItemMutation() }),
      { wrapper: englishWrapper(client) },
    );
    const reported = () =>
      toast.mock.calls.map(([options]) => (options as { description?: string }).description);

    await act(() =>
      result.current.add
        .mutateAsync({
          productId: 'p1',
          quantity: 1,
          name: 'Oak Chair',
          price: { amount: 100000, currency: 'IDR' },
          cartId: cart.id,
        })
        .then(
          () => undefined,
          () => undefined,
        ),
    );
    await act(() =>
      result.current.update.mutateAsync({ itemId: 'item-1', quantity: 9, cartId: cart.id }).then(
        () => undefined,
        () => undefined,
      ),
    );

    expect(reported()).toHaveLength(2);
    for (const description of reported()) {
      expect(description).toContain(text);
      expect(description).toContain('Oak Chair');
    }
  });
});

describe('promo field in English', () => {
  it('translates the schema validation message', async () => {
    const client = createQueryClient();
    const cart = createTestCart();
    seedCart(client, cart);
    const user = userEvent.setup();

    renderWithIntl(
      <QueryClientProvider client={client}>
        <PromoField cartId={cart.id} />
      </QueryClientProvider>,
      { locale: 'en' },
    );

    await user.click(screen.getByRole('button', { name: 'Apply' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Promo code is required');
  });

  it('keeps the Indonesian validation message by default', async () => {
    const client = createQueryClient();
    const cart = createTestCart();
    seedCart(client, cart);
    const user = userEvent.setup();

    renderWithIntl(
      <QueryClientProvider client={client}>
        <PromoField cartId={cart.id} />
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Terapkan' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Kode promo wajib diisi');
  });

  it('toasts the applied code', async () => {
    server.use(
      http.post(apiPath('/carts/:cartId/apply-voucher'), () => {
        return HttpResponse.json({ data: { discount: 20000 } });
      }),
    );
    const client = createQueryClient();
    const cart = createTestCart();
    seedCart(client, cart);
    const user = userEvent.setup();

    renderWithIntl(
      <QueryClientProvider client={client}>
        <PromoField cartId={cart.id} />
      </QueryClientProvider>,
      { locale: 'en' },
    );

    await user.type(screen.getByLabelText('Enter code'), 'save10');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Promo code applied',
          description: expect.stringMatching(/^Saves IDR\s20,000 at checkout\.$/),
        }),
      ),
    );
  });
});
