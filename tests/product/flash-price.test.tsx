import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import { ProductDetail } from '@/components/product-detail';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const mutate = vi.hoisted(() => vi.fn());
vi.mock('@/entities/cart/hooks', () => ({
  useAddToCartMutation: () => ({ mutate, isProductInFlight: () => false }),
}));

const HOUR = 3_600_000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const campaign = (id: string, salePrice: number, hours: [number, number]) => ({
  id,
  name: id,
  slug: id,
  status: 'ACTIVE',
  startsAt: at(hours[0]),
  endsAt: at(hours[1]),
  items: [
    {
      id: `${id}-item`,
      productId: 'p1',
      title: 'Kaos',
      slug: 'kaos',
      originalPrice: 249_000,
      salePrice,
      discountBps: 2000,
      stock: 2,
      soldCount: 0,
    },
  ],
});

function serve(campaigns: unknown[]) {
  server.use(
    http.get(apiPath('/flash-sales'), () => HttpResponse.json({ data: campaigns })),
    http.get(apiPath('/products/kaos'), () =>
      HttpResponse.json({
        data: {
          id: 'p1',
          title: 'Kaos',
          slug: 'kaos',
          price: 249_000,
          compareAt: null,
          inStock: true,
          stock: 50,
          images: null,
          specs: null,
          variants: [{ id: 'v1', sku: 'K', price: 249_000, stock: 50, attributes: { size: 'M' } }],
        },
      }),
    ),
  );
}

beforeEach(() => {
  mutate.mockReset();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});

describe('a product in a running flash sale', () => {
  it('shows and buys the cheapest running price, up to the units of that sale', async () => {
    serve([
      campaign('mahal', 220_000, [-1, 5]),
      campaign('murah', 199_000, [-1, 5]),
      campaign('besok', 99_000, [24, 48]),
    ]);
    renderWithIntl(<ProductDetail slug="kaos" />);

    await waitFor(() => expect(screen.getByTestId('product-price')).toHaveTextContent('199.000'));
    expect(screen.getByText('Flash Sale')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('add-to-cart'));
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        campaignId: 'murah',
        price: { amount: 199_000, currency: 'IDR' },
        maxQuantity: 2,
      }),
    );
  });

  it('sells at the regular price when no sale is running', async () => {
    serve([campaign('besok', 99_000, [24, 48])]);
    renderWithIntl(<ProductDetail slug="kaos" />);

    expect(await screen.findByTestId('product-price')).toHaveTextContent('249.000');
    await userEvent.click(screen.getByTestId('add-to-cart'));
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ campaignId: undefined, maxQuantity: 50 }),
    );
  });
});
