import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import { ProductCard } from '@/components/product-card';
import { ProductDetail } from '@/components/product-detail';
import { SavedForLater } from '@/components/saved-for-later';
import { useAddToCartMutation } from '@/entities/cart/hooks';
import { mapApiProductToProduct } from '@/lib/api/mappers/product';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';
import { useCartStore } from '@/stores/cart-store';
import { useSavedForLaterStore } from '@/stores/saved-for-later-store';

vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => ({ isAuthenticated: false, user: null }),
  useOptionalAuth: () => ({ isAuthenticated: false, isLoading: false, user: null }),
}));

const HOUR = 3_600_000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const product = (id: string) => ({
  id,
  title: `Kaos ${id}`,
  slug: id,
  price: 249_000,
  inStock: true,
  stock: 50,
});

/** A running sale of p1 with `units` left, and what was requested and put in the cart. */
function serve({ salePrice = 199_000, units = 2, ended = false, variantPrice = 249_000 } = {}) {
  const requests: string[] = [];
  const added: Array<Record<string, unknown>> = [];
  const track = (request: Request) => requests.push(new URL(request.url).pathname);
  server.use(
    http.get(apiPath('/flash-sales'), ({ request }) => {
      track(request);
      return HttpResponse.json({
        data: [
          {
            id: 'sale-1',
            name: 'Kilat',
            slug: 'kilat',
            status: 'ACTIVE',
            startsAt: at(-2),
            endsAt: at(ended ? -1 : 2),
            items: [
              {
                id: 'item-1',
                productId: 'p1',
                title: 'Kaos p1',
                slug: 'p1',
                originalPrice: 249_000,
                salePrice,
                discountBps: 2000,
                stock: units,
                soldCount: 0,
              },
            ],
          },
        ],
      });
    }),
    http.get(apiPath('/products/:slug'), ({ params, request }) => {
      track(request);
      return HttpResponse.json({
        data: {
          ...product(String(params.slug)),
          images: null,
          specs: null,
          variants: [{ id: 'v1', sku: 'K', price: variantPrice, stock: 50, attributes: {} }],
        },
      });
    }),
    http.post(apiPath('/carts/:cartId/items'), async ({ request }) => {
      added.push((await request.json()) as Record<string, unknown>);
      return HttpResponse.json({
        data: { id: 'cart-1', items: [], pricing: { subtotal: 0 }, currency: 'IDR' },
      });
    }),
  );
  return { requests, added };
}

beforeEach(() => {
  useCartStore.setState({ cartId: 'cart-1', anonId: 'anon-1' });
  useSavedForLaterStore.setState({ items: [] });
});

describe('a running flash sale on a product card', () => {
  const card = (id: string) => <ProductCard product={mapApiProductToProduct(product(id))} />;

  it('shows the sale price and buys at it', async () => {
    const { added } = serve();
    renderWithIntl(card('p1'));

    expect(await screen.findByText(/199\.000/)).toBeInTheDocument();
    expect(screen.getByText('-20%')).toBeInTheDocument();
    expect(screen.getByText(/249\.000/).closest('s')).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Keranjang' }));

    await waitFor(() => expect(added).toMatchObject([{ productId: 'p1', campaignId: 'sale-1' }]));
  });

  it('costs one request for a whole list', async () => {
    const { requests } = serve();
    renderWithIntl(
      <>
        {card('p1')}
        {card('p2')}
        {card('p3')}
      </>,
    );

    await screen.findByText(/199\.000/);
    expect(requests).toEqual([expect.stringMatching(/\/flash-sales$/)]);
  });

  it('is not applied once it has ended', async () => {
    const { added, requests } = serve({ ended: true });
    renderWithIntl(card('p1'));
    await waitFor(() => expect(requests).toHaveLength(1));

    expect(screen.queryByText(/199\.000/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keranjang' }));

    await waitFor(() => expect(added).toHaveLength(1));
    expect(added[0].campaignId ?? null).toBeNull();
  });
});

describe('a product saved for later', () => {
  const save = (quantity: number, price: number) =>
    useSavedForLaterStore.setState({
      items: [
        {
          productId: 'p1',
          variantId: 'v1',
          slug: 'p1',
          name: 'Kaos p1',
          quantity,
          price: { amount: price, currency: 'IDR' },
        },
      ],
    });
  const moveBack = () =>
    userEvent.click(screen.getByRole('button', { name: 'Pindahkan ke keranjang' }));

  it('goes back as far as the stock allows and keeps the rest', async () => {
    const { added } = serve({ ended: true });
    save(60, 249_000);
    renderWithIntl(<SavedForLater cartId="cart-1" />);

    expect(await screen.findByText(/Stok tinggal 50/)).toBeInTheDocument();
    await moveBack();

    await waitFor(() => expect(added).toMatchObject([{ qty: 50 }]));
    await waitFor(() =>
      expect(useSavedForLaterStore.getState().items).toMatchObject([{ quantity: 10 }]),
    );
  });

  it('counts what is in the cart already', async () => {
    serve({ ended: true });
    server.use(
      http.get(apiPath('/carts/cart-1'), () =>
        HttpResponse.json({
          data: {
            id: 'cart-1',
            items: [
              {
                id: 'line-1',
                productId: 'p1',
                variantId: 'v1',
                title: 'Kaos p1',
                slug: 'p1',
                qty: 50,
                unitPrice: 249_000,
                subtotal: 12_450_000,
              },
            ],
            pricing: { subtotal: 12_450_000 },
            currency: 'IDR',
          },
        }),
      ),
    );
    save(2, 249_000);
    renderWithIntl(<SavedForLater cartId="cart-1" />);

    expect(await screen.findByText(/sudah ada di keranjang/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pindahkan ke keranjang' })).toBeDisabled();
  });

  it('goes back at the sale price that is running now', async () => {
    const { added } = serve();
    save(2, 249_000);
    renderWithIntl(<SavedForLater cartId="cart-1" />);

    expect(await screen.findByText(/398\.000/)).toBeInTheDocument();
    await moveBack();

    await waitFor(() => expect(added).toMatchObject([{ campaignId: 'sale-1', qty: 2 }]));
  });

  it.each([
    ['the sale is over', { ended: true }, 1, /249\.000/],
    ['the sale has fewer units left', { units: 1 }, 2, /498\.000/],
    ['the variant is cheaper anyway', { variantPrice: 150_000 }, 1, /150\.000/],
  ])('shows and takes the regular price when %s', async (_when, options, quantity, price) => {
    const { added } = serve(options);
    // Parked while the sale price was in the cart.
    save(quantity, 199_000);
    renderWithIntl(<SavedForLater cartId="cart-1" />);

    expect(await screen.findByText(price)).toBeInTheDocument();
    await moveBack();

    await waitFor(() => expect(added).toHaveLength(1));
    expect(added[0].campaignId ?? null).toBeNull();
  });
});

describe('any other way into the cart, such as ordering again', () => {
  function Again() {
    const { mutate } = useAddToCartMutation();
    return (
      <button
        onClick={() =>
          mutate({
            productId: 'p1',
            variantId: 'v1',
            slug: 'p1',
            quantity: 1,
            name: 'Kaos p1',
            price: { amount: 300_000, currency: 'IDR' },
          })
        }
      >
        lagi
      </button>
    );
  }

  it('gets the running sale without asking for it', async () => {
    const { added } = serve();
    renderWithIntl(<Again />);
    await userEvent.click(screen.getByRole('button', { name: 'lagi' }));
    await waitFor(() => expect(added).toMatchObject([{ campaignId: 'sale-1' }]));
  });

  it('applies on the product page before the sale is on screen', async () => {
    const { added } = serve();
    let answer = () => {};
    const isAnswered = new Promise<void>((resolve) => (answer = resolve));
    server.use(
      http.get(apiPath('/flash-sales'), async () => {
        await isAnswered;
      }),
    );
    renderWithIntl(<ProductDetail slug="p1" />);
    await userEvent.click(await screen.findByTestId('add-to-cart'));
    expect(added).toEqual([]);
    answer();

    await waitFor(() => expect(added).toMatchObject([{ campaignId: 'sale-1' }]));
  });
});
