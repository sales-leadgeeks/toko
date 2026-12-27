import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import React, { type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const pushMock = vi.fn();
const replaceMock = vi.fn();
const prefetchMock = vi.fn();

vi.mock('next/navigation', async () => {
  const actual = await vi.importActual<typeof import('next/navigation')>('next/navigation');
  return {
    ...actual,
    useRouter: () => ({
      push: pushMock,
      replace: replaceMock,
      prefetch: prefetchMock,
    }),
  };
});

vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: { id: 'user-1', email: 'test@example.com', name: 'Test User' },
  }),
  useOptionalAuth: () => ({ isAuthenticated: true, isLoading: false }),
}));

beforeEach(() => {
  (globalThis as { React?: typeof React }).React = React;
  pushMock.mockClear();
  replaceMock.mockClear();
  prefetchMock.mockClear();
  server.events.removeAllListeners();
  keepSharedCart();
  useCartStore.getState().clearCart();
  window.localStorage.clear();
  window.sessionStorage.clear();
  // Set a cartId in localStorage so CheckoutPage can find the mock cart
  const mockCart = (globalThis as { __tokoCartMock?: { id: string } }).__tokoCartMock;
  if (mockCart?.id) {
    window.localStorage.setItem('cartId', mockCart.id);
  }
});

import { checkoutAtShownTotal, keepSharedCart } from './utils';

import CheckoutPage from '@/app/(storefront)/checkout/page';
import { getAddressListKey } from '@/entities/address/keys';
import { writeGuestAddresses } from '@/entities/address/storage';
import type { Address } from '@/entities/address/types';
import { loadOrderDraft } from '@/entities/checkout/utils/draftStorage';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';
import { formatCurrency } from '@/shared/i18n/format';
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

describe('CheckoutPage', () => {
  it('selects shipping option and proceeds to confirmation', async () => {
    const seed: Address[] = [
      {
        id: 'addr-primary',
        receiverName: 'Primary User',
        phone: '0811111111',
        addressLine1: 'Jl. Utama',
        city: 'Jakarta',
        province: 'DKI Jakarta',
        postalCode: '12120',
        country: 'ID',
        isDefault: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];
    writeGuestAddresses(seed);

    server.use(
      http.post(apiPath('/carts/:cartId/quote/shipping'), () =>
        HttpResponse.json({
          data: [
            {
              service: 'REG',
              description: 'JNE Reguler',
              cost: 15000,
              etd: '2-3 Hari',
            },
          ],
        }),
      ),
    );
    checkoutAtShownTotal('order-checkout-1');

    const user = userEvent.setup();
    const queryClient = createQueryClient();
    // Pre-populate queryClient so address list is immediately available
    queryClient.setQueryData(getAddressListKey('user-1'), seed);

    function Wrapper({ children }: { children: ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    }

    render(<CheckoutPage />, { wrapper: Wrapper });

    await waitFor(() => {
      // Scope to the page heading — "Checkout" also appears as the current
      // breadcrumb label, so a bare text match would be ambiguous.
      expect(screen.getByRole('heading', { name: 'Checkout' })).toBeInTheDocument();
    });

    await user.click(
      await screen.findByRole('radio', { name: /primary user/i }, { timeout: 5000 }),
    );

    await waitFor(() => {
      expect(screen.getByText('Opsi Pengiriman')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('radio', { name: /transfer bank/i }));

    const proceedButton = screen.getByRole('button', { name: /bayar sekarang/i });

    await waitFor(() => {
      expect(proceedButton).toBeEnabled();
    });

    await user.click(proceedButton);

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith('/checkout/review?orderId=order-checkout-1');
    });
  });

  describe('server draft totals', () => {
    const seed: Address[] = [
      {
        id: 'addr-primary',
        receiverName: 'Primary User',
        phone: '0811111111',
        addressLine1: 'Jl. Utama',
        city: 'Jakarta',
        province: 'DKI Jakarta',
        postalCode: '12120',
        country: 'ID',
        isDefault: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    // Intl inserts a non-breaking space after "Rp"; Testing Library normalizes it.
    const money = (value: number) => formatCurrency(value).replace(/\u00a0/g, ' ');

    type Totals = {
      subtotal: number;
      discount: number;
      tax: number;
      shipping: number;
      total: number;
    };

    function draftResponse(
      body: { cartId: string; shippingService: string },
      totals: Totals,
      cost = totals.shipping,
    ) {
      return HttpResponse.json(
        {
          data: {
            cartId: body.cartId,
            address: {
              receiverName: 'Primary User',
              phone: '0811111111',
              addressLine1: 'Jl. Utama',
              city: 'Jakarta',
              province: 'DKI Jakarta',
              postalCode: '12120',
              country: 'ID',
            },
            shippingOption: {
              id: body.shippingService,
              courier: 'jne',
              service: 'REG',
              etd: '2-3 Hari',
              cost,
            },
            totals,
          },
        },
        { status: 201 },
      );
    }

    function quoteHandler() {
      return http.post(apiPath('/carts/:cartId/quote/shipping'), () =>
        HttpResponse.json({
          data: [{ service: 'REG', description: 'JNE Reguler', cost: 15000, etd: '2-3 Hari' }],
        }),
      );
    }

    function renderPage() {
      writeGuestAddresses(seed);
      const queryClient = createQueryClient();
      queryClient.setQueryData(getAddressListKey('user-1'), seed);
      function Wrapper({ children }: { children: ReactNode }) {
        return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
      }
      render(<CheckoutPage />, { wrapper: Wrapper });
      return userEvent.setup();
    }

    const summary = () => screen.getByText('Ringkasan Pesanan').closest('aside')!;
    const proceedButton = () => screen.getByRole('button', { name: /bayar sekarang/i });

    it('renders draft totals and sends the quoted cost as the expected shippingCost', async () => {
      const draftTotals = {
        subtotal: 300000,
        discount: 0,
        tax: 33000,
        shipping: 15000,
        total: 348000,
      };
      const checkoutBodies: Array<Record<string, unknown>> = [];
      server.use(
        quoteHandler(),
        http.post(apiPath('/checkout/draft'), async ({ request }) =>
          draftResponse((await request.json()) as never, draftTotals),
        ),
        http.post(apiPath('/checkout'), async ({ request }) => {
          checkoutBodies.push((await request.json()) as Record<string, unknown>);
          return HttpResponse.json(
            {
              data: {
                orderId: 'order-draft-1',
                orderNumber: 'ORD-0002',
                status: 'pending_payment',
                total: 348000,
              },
            },
            { status: 201 },
          );
        }),
      );

      const user = renderPage();

      await waitFor(() => expect(within(summary()).getByText(money(348000))).toBeInTheDocument(), {
        timeout: 8000,
      });
      expect(within(summary()).getByText(money(33000))).toBeInTheDocument();

      await waitFor(() => expect(proceedButton()).toBeEnabled());
      await user.click(proceedButton());

      await waitFor(() =>
        expect(replaceMock).toHaveBeenCalledWith('/checkout/review?orderId=order-draft-1'),
      );
      expect(checkoutBodies[0]).toMatchObject({
        shippingAddressId: 'addr-primary',
        shippingService: 'jne-reg',
        shippingCost: 15000,
      });
      // The review page gets the server draft, not browser-computed totals.
      expect(loadOrderDraft('order-draft-1')?.totals).toEqual(draftTotals);
    });

    it('re-quotes and explains SHIPPING_COST_CHANGED instead of ordering', async () => {
      let draftCalls = 0;
      let quoteCalls = 0;
      server.use(
        http.post(apiPath('/carts/:cartId/quote/shipping'), () => {
          quoteCalls += 1;
          return HttpResponse.json({
            data: [{ service: 'REG', description: 'JNE Reguler', cost: 15000, etd: '2-3 Hari' }],
          });
        }),
        http.post(apiPath('/checkout/draft'), async ({ request }) => {
          draftCalls += 1;
          return draftResponse((await request.json()) as never, {
            subtotal: 300000,
            discount: 0,
            tax: 33000,
            shipping: 15000,
            total: 348000,
          });
        }),
        http.post(apiPath('/checkout'), () =>
          HttpResponse.json(
            {
              error: {
                code: 'SHIPPING_COST_CHANGED',
                message: 'shipping cost changed',
                details: { expected: 15000, actual: 18000 },
              },
            },
            { status: 409 },
          ),
        ),
      );

      const user = renderPage();
      await waitFor(() => expect(proceedButton()).toBeEnabled(), { timeout: 8000 });
      const draftsBefore = draftCalls;
      const quotesBefore = quoteCalls;

      await user.click(proceedButton());

      expect(
        await screen.findAllByText(/Ongkos kirim telah diperbarui/i, {}, { timeout: 5000 }),
      ).not.toHaveLength(0);
      await waitFor(() => {
        expect(draftCalls).toBeGreaterThan(draftsBefore);
        expect(quoteCalls).toBeGreaterThan(quotesBefore);
      });
      expect(replaceMock).not.toHaveBeenCalled();
    });

    it('shows a retryable error state when the draft answers SHIPPING_UNAVAILABLE', async () => {
      let failing = true;
      server.use(
        quoteHandler(),
        http.post(apiPath('/checkout/draft'), async ({ request }) => {
          const body = (await request.json()) as never;
          if (failing) {
            return HttpResponse.json(
              {
                error: {
                  code: 'SHIPPING_UNAVAILABLE',
                  message: 'shipping provider failed',
                  details: { retryable: true },
                },
              },
              { status: 502 },
            );
          }
          return draftResponse(body, {
            subtotal: 300000,
            discount: 0,
            tax: 33000,
            shipping: 15000,
            total: 348000,
          });
        }),
      );

      const user = renderPage();

      expect(
        await screen.findByText(/Layanan pengiriman sedang tidak tersedia/i, {}, { timeout: 8000 }),
      ).toBeInTheDocument();
      expect(proceedButton()).toBeDisabled();

      failing = false;
      await user.click(within(summary()).getByRole('button', { name: /coba lagi/i }));

      await waitFor(() => expect(within(summary()).getByText(money(348000))).toBeInTheDocument());
      await waitFor(() => expect(proceedButton()).toBeEnabled());
    });

    it('disables place-order with an explanation when the draft total is zero', async () => {
      server.use(
        quoteHandler(),
        http.post(apiPath('/checkout/draft'), async ({ request }) =>
          draftResponse((await request.json()) as never, {
            subtotal: 0,
            discount: 0,
            tax: 0,
            shipping: 0,
            total: 0,
          }),
        ),
      );

      renderPage();

      expect(
        await screen.findAllByText(/Total pesanan Rp0 tidak dapat dibayar/i, {}, { timeout: 8000 }),
      ).not.toHaveLength(0);
      expect(proceedButton()).toBeDisabled();
    });

    it('maps ORDER_TOTAL_NOT_PAYABLE from checkout to the same explanation', async () => {
      server.use(
        quoteHandler(),
        http.post(apiPath('/checkout/draft'), async ({ request }) =>
          draftResponse((await request.json()) as never, {
            subtotal: 300000,
            discount: 0,
            tax: 33000,
            shipping: 15000,
            total: 348000,
          }),
        ),
        http.post(apiPath('/checkout'), () =>
          HttpResponse.json(
            {
              error: {
                code: 'ORDER_TOTAL_NOT_PAYABLE',
                message: 'order total is not payable',
                details: { total: 0 },
              },
            },
            { status: 409 },
          ),
        ),
      );

      const user = renderPage();
      await waitFor(() => expect(proceedButton()).toBeEnabled(), { timeout: 8000 });
      await user.click(proceedButton());

      expect(
        await screen.findAllByText(/Total pesanan Rp0 tidak dapat dibayar/i, {}, { timeout: 5000 }),
      ).not.toHaveLength(0);
      expect(replaceMock).not.toHaveBeenCalled();
    });

    it('asks for no draft and returns to the cart when the cart is empty', async () => {
      const drafts = vi.fn();
      const emptyCart = (id: string) =>
        HttpResponse.json({
          data: {
            id,
            currency: 'IDR',
            items: [],
            pricing: { subtotal: 0, discount: 0, tax: 0, shipping: 0, total: 0 },
          },
        });
      server.use(
        quoteHandler(),
        http.get(apiPath('/carts'), () => emptyCart('cart-empty')),
        http.get(apiPath('/carts/:cartId'), ({ params }) => emptyCart(String(params.cartId))),
        http.post(apiPath('/checkout/draft'), () => {
          drafts();
          return HttpResponse.json({ error: { code: 'BAD_REQUEST' } }, { status: 400 });
        }),
      );

      renderPage();
      await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/cart'), { timeout: 5000 });
      expect(drafts).not.toHaveBeenCalled();
    });

    describe('when the order costs something else than shown', () => {
      const shown = {
        subtotal: 300000,
        discount: 30000,
        tax: 29700,
        shipping: 15000,
        total: 314700,
      };

      async function orderAtOtherTotal() {
        const cancelled = vi.fn();
        const emptied = vi.fn();
        server.use(
          quoteHandler(),
          http.post(apiPath('/checkout/draft'), async ({ request }) =>
            draftResponse((await request.json()) as never, shown),
          ),
          http.post(apiPath('/checkout'), () =>
            HttpResponse.json(
              {
                data: {
                  orderId: 'order-dearer',
                  orderNumber: 'ORD-DEARER',
                  status: 'pending_payment',
                  total: 348000,
                },
              },
              { status: 201 },
            ),
          ),
          http.post(apiPath('/orders/:orderId/cancel'), ({ params }) => {
            cancelled(params.orderId);
            return HttpResponse.json({ data: { status: 'cancelled' } });
          }),
          http.delete(apiPath('/carts/:cartId/voucher'), () => {
            emptied();
            return HttpResponse.json({ data: { voucher: null } });
          }),
        );
        const user = renderPage();
        await waitFor(() => expect(proceedButton()).toBeEnabled(), { timeout: 8000 });
        await user.click(proceedButton());
        const dialog = await screen.findByRole('dialog', { name: 'Total pesanan berubah' });
        expect(dialog).toHaveTextContent(money(314700));
        expect(dialog).toHaveTextContent(money(348000));
        expect(replaceMock).not.toHaveBeenCalled();
        expect(emptied).not.toHaveBeenCalled();
        return { user, dialog, cancelled, emptied };
      }

      it('goes on to the payment only when the customer accepts the new total', async () => {
        const { user, dialog, cancelled, emptied } = await orderAtOtherTotal();

        await user.click(within(dialog).getByRole('button', { name: /^Bayar Rp\s348\.000$/ }));

        await waitFor(() =>
          expect(replaceMock).toHaveBeenCalledWith('/checkout/review?orderId=order-dearer'),
        );
        expect(replaceMock).not.toHaveBeenCalledWith('/cart');
        expect(cancelled).not.toHaveBeenCalled();
        await waitFor(() => expect(emptied).toHaveBeenCalled());
        // The review page must not show the total that no longer holds.
        expect(loadOrderDraft('order-dearer')).toBeNull();
      });

      it('can cancel the order and keeps the cart', async () => {
        const { user, dialog, cancelled, emptied } = await orderAtOtherTotal();

        await user.click(within(dialog).getByRole('button', { name: 'Batalkan pesanan' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(cancelled).toHaveBeenCalledWith('order-dearer');
        expect(emptied).not.toHaveBeenCalled();
        expect(replaceMock).not.toHaveBeenCalled();
        await waitFor(() => expect(proceedButton()).toBeEnabled());
      });

      it('stays open when the cancellation fails', async () => {
        const { user, dialog } = await orderAtOtherTotal();
        server.use(
          http.post(apiPath('/orders/:orderId/cancel'), () =>
            HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
          ),
        );

        await user.click(within(dialog).getByRole('button', { name: 'Batalkan pesanan' }));

        expect(await within(dialog).findByRole('alert')).toHaveTextContent(
          'Pesanan belum bisa dibatalkan.',
        );
        expect(dialog).toBeInTheDocument();
      });
    });

    describe('when the cart is not what it was', () => {
      const totals = {
        subtotal: 300000,
        discount: 0,
        tax: 33000,
        shipping: 15000,
        total: 348000,
      };
      const line = (id: string) => ({
        id,
        productId: `product-${id}`,
        variantId: null,
        title: `Produk ${id}`,
        slug: id,
        qty: 1,
        unitPrice: 150000,
        subtotal: 150000,
      });

      /** A cart the test changes, and how many orders were sent. */
      function serveCart() {
        const state = { lines: [line('a')], orders: 0, removed: [] as string[] };
        useCartStore.setState({ cartId: 'cart-mine', anonId: null });
        server.use(
          quoteHandler(),
          http.get(apiPath('/carts/:cartId'), () =>
            HttpResponse.json({
              data: {
                id: 'cart-mine',
                items: state.lines,
                currency: 'IDR',
                pricing: { subtotal: 150000 * state.lines.length, discount: 0, tax: 0 },
              },
            }),
          ),
          http.post(apiPath('/checkout/draft'), async ({ request }) =>
            draftResponse((await request.json()) as never, totals),
          ),
          http.delete(apiPath('/carts/:cartId/items/:itemId'), ({ params }) => {
            state.removed.push(String(params.itemId));
            return HttpResponse.json({ data: { id: params.cartId, items: [] } });
          }),
        );
        return state;
      }
      const answerCheckout = (state: { orders: number }, answer: () => Response) =>
        server.use(
          http.post(apiPath('/checkout'), () => {
            state.orders += 1;
            return answer() as never;
          }),
        );
      const placed = (total: number) =>
        HttpResponse.json(
          {
            data: { orderId: 'order-1', orderNumber: 'ORD-1', status: 'pending_payment', total },
          },
          { status: 201 },
        );
      const refuse = (code: string, status: number, message: string) => () =>
        HttpResponse.json({ error: { code, message } }, { status });

      it('orders nothing the customer has not seen, and shows the new cart first', async () => {
        const cart = serveCart();
        answerCheckout(cart, () => placed(totals.total));
        const user = renderPage();
        await waitFor(() => expect(proceedButton()).toBeEnabled(), { timeout: 8000 });

        // Added from another tab or device.
        cart.lines = [line('a'), line('b')];
        await user.click(proceedButton());

        expect(await screen.findByText(/Isi keranjang Anda berubah/)).toBeInTheDocument();
        expect(cart.orders).toBe(0);

        await waitFor(() => expect(proceedButton()).toBeEnabled());
        await user.click(proceedButton());
        await waitFor(() => expect(replaceMock).toHaveBeenCalled());
        expect(cart.orders).toBe(1);
        await waitFor(() => expect(cart.removed.sort()).toEqual(['a', 'b']));
      });

      it('leaves nothing of a dearer order in the cart', async () => {
        const cart = serveCart();
        answerCheckout(cart, () => {
          // Added in the moment between the check and the order.
          cart.lines = [line('a'), line('b')];
          return placed(498000);
        });
        const user = renderPage();
        await waitFor(() => expect(proceedButton()).toBeEnabled(), { timeout: 8000 });
        await user.click(proceedButton());
        await user.click(await screen.findByRole('button', { name: /^Bayar Rp/ }));

        await waitFor(() => expect(cart.removed.sort()).toEqual(['a', 'b']));
      });

      it.each([
        [
          'stock',
          refuse('BAD_REQUEST', 400, 'insufficient stock for Kaos Hitam'),
          'Stok Kaos Hitam tidak mencukupi.',
        ],
        [
          'the flash sale',
          refuse('BAD_REQUEST', 400, 'flash sale stock unavailable for Kaos Hitam'),
          'Flash sale Kaos Hitam sudah berakhir atau stoknya habis.',
        ],
        [
          'the product',
          refuse('PRODUCT_UNAVAILABLE', 409, 'Kaos Hitam is no longer available'),
          'Kaos Hitam sudah tidak dijual.',
        ],
      ])('names the product when %s is gone and leads to the cart', async (_what, answer, text) => {
        const cart = serveCart();
        answerCheckout(cart, answer);
        const user = renderPage();
        await waitFor(() => expect(proceedButton()).toBeEnabled(), { timeout: 8000 });
        await user.click(proceedButton());

        expect((await screen.findAllByText(new RegExp(text)))[0]).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Buka keranjang' })).toHaveAttribute(
          'href',
          '/cart',
        );
        expect(cart.removed).toEqual([]);
      });
    });

    it('never sends the customer to the cart once the order is placed', async () => {
      server.use(
        http.get(apiPath('/carts'), () =>
          HttpResponse.json({ error: { code: 'NO_CONTENT', message: 'none' } }),
        ),
      );
      useCartStore.setState({ cartId: 'cart-mine', anonId: null });
      checkoutAtShownTotal('order-placed');

      const user = renderPage();
      await waitFor(() => expect(proceedButton()).toBeEnabled(), { timeout: 8000 });
      await user.click(proceedButton());

      await waitFor(() => expect(useCartStore.getState().cartId).toBeNull());
      // Long enough for the empty cart to be read.
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(replaceMock.mock.calls).toEqual([['/checkout/review?orderId=order-placed']]);
    });

    it('explains a failed cart request instead of going to the cart', async () => {
      let isDown = true;
      server.use(
        quoteHandler(),
        http.get(apiPath('/carts/:cartId'), () =>
          isDown
            ? HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 })
            : undefined,
        ),
      );
      useCartStore.setState({ cartId: 'cart-mine', anonId: null });
      const user = renderPage();

      expect(await screen.findByRole('alert')).toHaveTextContent('Keranjang belum bisa dimuat');
      expect(replaceMock).not.toHaveBeenCalled();

      isDown = false;
      await user.click(screen.getByRole('button', { name: 'Coba lagi' }));
      expect(await screen.findByRole('heading', { name: 'Checkout' })).toBeInTheDocument();
    });

    it('offers a retry when shipping cannot be quoted, and says when there is none', async () => {
      let answer: 'error' | 'none' | 'rates' = 'error';
      server.use(
        http.post(apiPath('/carts/:cartId/quote/shipping'), () => {
          if (answer === 'error') {
            return HttpResponse.json(
              { error: { code: 'SHIPPING_ERROR', message: 'failed to fetch rates' } },
              { status: 502 },
            );
          }
          return HttpResponse.json({
            data:
              answer === 'none'
                ? []
                : [{ service: 'REG', description: 'JNE Reguler', cost: 15000, etd: '2-3' }],
          });
        }),
      );
      const user = renderPage();
      const refresh = () => screen.getByRole('button', { name: 'Perbarui ongkir' });

      expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent(
        'Layanan pengiriman sedang tidak tersedia. Silakan coba lagi.',
      );

      answer = 'none';
      await user.click(refresh());
      expect(await screen.findByText('Tidak ada opsi pengiriman yang tersedia.')).toBeVisible();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      answer = 'rates';
      await user.click(refresh());
      expect(await screen.findByRole('radio', { name: /JNE REG/ })).toBeChecked();
    });

    describe('with two addresses', () => {
      const second: Address = {
        ...seed[0],
        id: 'addr-second',
        receiverName: 'Second User',
        city: 'Bandung',
        isDefault: false,
      };

      function renderWith(addresses: Address[]) {
        const queryClient = createQueryClient();
        queryClient.setQueryData(getAddressListKey('user-1'), addresses);
        const view = render(
          <QueryClientProvider client={queryClient}>
            <CheckoutPage />
          </QueryClientProvider>,
        );
        return { ...view, queryClient, user: userEvent.setup() };
      }

      const twoRates = () =>
        http.post(apiPath('/carts/:cartId/quote/shipping'), () =>
          HttpResponse.json({
            data: [
              { service: 'REG', description: 'Reguler', cost: 15000, etd: '2-3' },
              { service: 'YES', description: 'Besok sampai', cost: 35000, etd: '1' },
            ],
          }),
        );

      it('keeps the address, shipping and payment choice when the shopper comes back', async () => {
        server.use(twoRates());
        const { user, unmount } = renderWith([seed[0], second]);
        await user.click(
          await screen.findByRole('radio', { name: /second user/i }, { timeout: 5000 }),
        );
        await user.click(await screen.findByRole('radio', { name: /JNE YES/ }));
        await user.click(screen.getByRole('radio', { name: /gopay/i }));
        await waitFor(() => expect(proceedButton()).toBeEnabled());
        unmount();

        // The addresses are still cached, as after a look at the cart.
        renderWith([seed[0], second]);

        expect(await screen.findByRole('radio', { name: /second user/i })).toBeChecked();
        expect(screen.getByRole('radio', { name: /gopay/i })).toBeChecked();
        await waitFor(() => expect(proceedButton()).toBeEnabled(), { timeout: 5000 });
        expect(screen.getByRole('radio', { name: /JNE YES/ })).toBeChecked();
        expect(screen.getByRole('radio', { name: /second user/i })).toBeChecked();
      });

      it('quotes and prices again when the address in use moves to another city', async () => {
        const quoted: string[] = [];
        let drafts = 0;
        server.use(
          http.post(apiPath('/carts/:cartId/quote/shipping'), async ({ request }) => {
            const { destination } = (await request.json()) as { destination: string };
            quoted.push(destination);
            const cost = destination === 'Medan' ? 60000 : 15000;
            return HttpResponse.json({
              data: [{ service: 'REG', description: 'Reguler', cost, etd: '2-3' }],
            });
          }),
          http.post(apiPath('/checkout/draft'), async ({ request }) => {
            drafts += 1;
            return draftResponse((await request.json()) as never, {
              subtotal: 300000,
              discount: 0,
              tax: 33000,
              shipping: 15000,
              total: 348000,
            });
          }),
        );
        const { queryClient } = renderWith([seed[0]]);
        await waitFor(() => expect(proceedButton()).toBeEnabled(), { timeout: 8000 });
        const draftsBefore = drafts;

        act(() => {
          queryClient.setQueryData(getAddressListKey('user-1'), [
            { ...seed[0], city: 'Medan', updatedAt: '2026-12-31T00:00:00Z' },
          ]);
        });

        await waitFor(() => expect(quoted.at(-1)).toBe('Medan'));
        expect(await screen.findByText(money(60000))).toBeInTheDocument();
        expect(drafts).toBeGreaterThan(draftsBefore);
      });
    });
  });
});
