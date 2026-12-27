import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import { UserHome } from '@/components/user-home';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const user = vi.hoisted(() => ({
  id: 'user-1',
  name: 'Budi',
  email: 'budi@toko.test',
  emailVerified: false,
}));

vi.mock('@/components/providers/AuthProvider', () => {
  const value = () => ({ isAuthenticated: true, isLoading: false, user });
  return { useAuth: value, useOptionalAuth: value };
});

function serveOrders(orders: unknown[]) {
  server.use(
    http.get(apiPath('/orders'), () =>
      HttpResponse.json({
        data: orders,
        pagination: { page: 1, perPage: 1, totalItems: orders.length },
      }),
    ),
  );
}

const order = (overrides: Record<string, unknown> = {}) => ({
  id: 'order-9',
  orderNumber: 'ORD-20261227-009',
  status: 'packed',
  statusLabel: 'Dikemas',
  total: 150000,
  currency: 'IDR',
  itemCount: 1,
  createdAt: '2026-12-27T08:00:00Z',
  ...overrides,
});

beforeEach(() => {
  user.emailVerified = false;
  serveOrders([]);
});

describe('home of a signed-in customer', () => {
  it('claims a verified email only when it is', async () => {
    const { unmount } = renderWithIntl(<UserHome />);
    expect(screen.queryByText('Email terverifikasi')).not.toBeInTheDocument();
    unmount();

    user.emailVerified = true;
    renderWithIntl(<UserHome />);
    expect(screen.getByText('Email terverifikasi')).toBeInTheDocument();
  });

  it('shows the real latest order with a link to it', async () => {
    serveOrders([order()]);
    renderWithIntl(<UserHome />);

    expect(await screen.findByText('ORD-20261227-009 · Dikemas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lihat pesanan' })).toHaveAttribute(
      'href',
      '/account/orders/order-9',
    );
  });

  it('translates the status instead of showing the API label', async () => {
    serveOrders([order({ status: 'pending_payment', statusLabel: 'Menunggu Pembayaran' })]);
    renderWithIntl(<UserHome />, { locale: 'en' });

    expect(await screen.findByText('ORD-20261227-009 · Awaiting Payment')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pay now' })).toHaveAttribute(
      'href',
      '/order/confirmation/order-9',
    );
  });

  it('says nothing about orders to someone who has none', async () => {
    const onOrders = vi.fn();
    server.events.on('response:mocked', ({ request }) => {
      if (request.url.includes('/orders')) onOrders();
    });
    renderWithIntl(<UserHome />);
    await waitFor(() => expect(onOrders).toHaveBeenCalled());

    expect(screen.queryByText('Pesanan terakhir')).not.toBeInTheDocument();
    expect(screen.queryByText(/kurir/)).not.toBeInTheDocument();
    server.events.removeAllListeners();
  });

  it('lists only discounted products under the deals tab', async () => {
    const product = (id: string, compareAt?: number) => ({
      id,
      title: `Produk ${id}`,
      slug: id,
      price: 100000,
      compareAt,
      inStock: true,
      stock: 3,
      badges: [],
      rating: 0,
      reviewCount: 0,
    });
    server.use(
      http.get(apiPath('/products'), () =>
        HttpResponse.json({
          data: [product('normal'), product('diskon', 150000)],
          pagination: { page: 1, perPage: 100, totalItems: 2 },
        }),
      ),
    );
    renderWithIntl(<UserHome />);

    await userEvent.click(screen.getByRole('tab', { name: 'Diskon' }));

    expect(await screen.findByRole('link', { name: 'Produk diskon' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Produk normal' })).not.toBeInTheDocument();
  });
});
