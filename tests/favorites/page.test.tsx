import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import FavoritesPage from '@/app/(storefront)/favorites/page';
import { writeGuestFavorites } from '@/entities/favorites/storage';
import { products } from '@/mocks/fixtures';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const auth = vi.hoisted(() => ({ isAuthenticated: false }));

vi.mock('@/components/providers/AuthProvider', () => {
  const value = () => ({
    isAuthenticated: auth.isAuthenticated,
    isLoading: false,
    user: auth.isAuthenticated ? { id: 'user-1' } : null,
  });
  return { useAuth: value, useOptionalAuth: value };
});

const [listed] = products;

const accountFavorite = (overrides: Record<string, unknown> = {}) => ({
  product_id: listed.id,
  product_name: listed.title,
  product_slug: listed.slug,
  price: listed.price,
  image_url: null,
  created_at: '2026-10-01T00:00:00Z',
  ...overrides,
});

beforeEach(() => {
  auth.isAuthenticated = false;
  localStorage.removeItem('toko:favorites:guest');
});

describe('favorites page', () => {
  it('invites to save products when there are none', async () => {
    renderWithIntl(<FavoritesPage />);

    expect(await screen.findByText('Belum ada favorit')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Favorit Saya' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Jelajahi produk' })).toHaveAttribute(
      'href',
      '/products',
    );
  });

  it('lists the favorites of the account, not those of the device, once signed in', async () => {
    auth.isAuthenticated = true;
    server.use(http.get(apiPath('/favorites'), () => HttpResponse.json([accountFavorite()])));

    renderWithIntl(<FavoritesPage />);

    expect(await screen.findByRole('link', { name: listed.title })).toBeInTheDocument();
    expect(screen.getByText('1 produk')).toBeInTheDocument();
  });

  it('tells a guest that the list lives on this device', async () => {
    writeGuestFavorites([
      {
        productId: listed.id,
        productName: listed.title,
        productSlug: listed.slug,
        price: listed.price,
        createdAt: '2026-10-01T00:00:00Z',
      },
    ]);

    renderWithIntl(<FavoritesPage />);

    expect(await screen.findByRole('link', { name: listed.title })).toBeInTheDocument();
    expect(screen.getByText(/Tersimpan di perangkat ini/)).toBeInTheDocument();
  });

  it('does not invent stock or a rating for a product the catalog list does not have', async () => {
    auth.isAuthenticated = true;
    server.use(
      http.get(apiPath('/favorites'), () =>
        HttpResponse.json([
          accountFavorite({
            product_id: 'not-in-catalog',
            product_name: 'Produk Lama',
            product_slug: 'produk-lama',
          }),
        ]),
      ),
    );

    renderWithIntl(<FavoritesPage />);

    const card = await screen.findByTestId('product-card');
    expect(within(card).getByRole('link', { name: 'Lihat produk' })).toHaveAttribute(
      'href',
      '/products/produk-lama',
    );
    expect(within(card).queryByRole('button', { name: 'Keranjang' })).not.toBeInTheDocument();
    expect(within(card).queryByRole('img', { name: /Rating/ })).not.toBeInTheDocument();
  });

  it('offers to try again when the account favorites cannot be loaded', async () => {
    auth.isAuthenticated = true;
    server.use(
      http.get(apiPath('/favorites'), () =>
        HttpResponse.json({ error: { code: 'LIST_FAILED', message: 'x' } }, { status: 500 }),
      ),
    );

    renderWithIntl(<FavoritesPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Favorit Anda belum bisa dimuat.');
    expect(screen.queryByText('Belum ada favorit')).not.toBeInTheDocument();
  });
});
