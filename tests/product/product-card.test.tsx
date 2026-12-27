import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import { ProductCard } from '@/components/product-card';
import { mapApiProductToProduct } from '@/lib/api/mappers/product';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const mutate = vi.hoisted(() => vi.fn());
vi.mock('@/entities/cart/hooks', () => ({
  useAddToCartMutation: () => ({ mutate, mutateAsync: mutate, isPending: false }),
}));
vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => ({ isAuthenticated: false, user: null }),
  useOptionalAuth: () => ({ isAuthenticated: false, isLoading: false, user: null }),
}));

const api = {
  id: 'p1',
  title: 'Kaos Hitam',
  slug: 'kaos-hitam',
  price: 249000,
  inStock: true,
  stock: 12,
  rating: 0,
  reviewCount: 0,
};

const variant = (id: string, size: string) => ({
  id,
  sku: id,
  price: 249000,
  stock: 5,
  attributes: { size },
});

function serveDetail(variants: unknown[]) {
  server.use(
    http.get(apiPath('/products/kaos-hitam'), () =>
      HttpResponse.json({ data: { ...api, description: '', images: [], variants } }),
    ),
  );
}

beforeEach(() => mutate.mockReset());

describe('product card rating', () => {
  it('shows no stars for a product nobody reviewed', () => {
    renderWithIntl(<ProductCard product={mapApiProductToProduct(api)} />);
    expect(screen.queryByText('0,0')).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Rating/ })).not.toBeInTheDocument();
  });

  it('shows the average and the number of reviews', () => {
    renderWithIntl(
      <ProductCard product={mapApiProductToProduct({ ...api, rating: 4.5, reviewCount: 2 })} />,
    );
    expect(screen.getByRole('img', { name: 'Rating 4,5 dari 5, 2 ulasan' })).toBeInTheDocument();
  });

  it('leaves the count out when the API sends an average alone', () => {
    const { reviewCount: _omitted, ...recommendation } = { ...api, rating: 4.5 };
    renderWithIntl(<ProductCard product={mapApiProductToProduct(recommendation)} />);
    expect(screen.getByRole('img', { name: 'Rating 4,5 dari 5' })).toBeInTheDocument();
    expect(screen.queryByText('(0)')).not.toBeInTheDocument();
  });
});

describe('product card availability', () => {
  it('can be bought when the API says in stock without a count', () => {
    const { stock: _omitted, ...recommendation } = api;
    renderWithIntl(<ProductCard product={mapApiProductToProduct(recommendation)} />);
    expect(screen.getByRole('button', { name: 'Keranjang' })).toBeEnabled();
  });

  it('is sold out only when the API says so', () => {
    renderWithIntl(
      <ProductCard product={mapApiProductToProduct({ ...api, inStock: false, stock: 0 })} />,
    );
    expect(screen.getByRole('button', { name: 'Habis' })).toBeDisabled();
  });
});

describe('adding from a product card', () => {
  it('asks which variant to add when there are several', async () => {
    serveDetail([variant('size-m', 'M'), variant('size-l', 'L')]);
    const user = userEvent.setup();
    renderWithIntl(<ProductCard product={mapApiProductToProduct(api)} />);

    await user.click(screen.getByRole('button', { name: 'Keranjang' }));

    const dialog = await screen.findByRole('dialog', { name: 'Kaos Hitam' }, { timeout: 5000 });
    expect(mutate).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('button', { name: 'Pilih varian' })).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: /^L/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Tambah ke Keranjang' }));

    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ productId: 'p1', variantId: 'size-l', quantity: 1 }),
    );
  });

  it('adds the only variant directly', async () => {
    serveDetail([variant('one-size', 'All')]);
    renderWithIntl(<ProductCard product={mapApiProductToProduct(api)} />);

    await userEvent.click(screen.getByRole('button', { name: 'Keranjang' }));

    await waitFor(() =>
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({ productId: 'p1', variantId: 'one-size' }),
      ),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
