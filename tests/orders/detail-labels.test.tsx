import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import OrderDetailPage from '@/app/(storefront)/account/orders/[orderId]/page';
import OrderConfirmationPage from '@/app/(storefront)/order/confirmation/[orderId]/page';
import { buildOrderDetail } from '@/mocks/factories/order';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const ORDER_ID = '713fe408-07c2-46ac-9ea6-a151bb6e3005';

// Offers push notifications from its own data; not part of this page's behaviour.
vi.mock('@/entities/web-push/ui/PushNotificationBanner', () => ({
  PushNotificationBanner: () => null,
}));
vi.mock('next/navigation', () => ({
  useParams: () => ({ orderId: ORDER_ID }),
  usePathname: () => '/order/confirmation',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'user-1' } }),
  useOptionalAuth: () => ({ isAuthenticated: true, isLoading: false }),
}));

function serveOrder(overrides: Record<string, unknown>) {
  const base = buildOrderDetail(ORDER_ID);
  server.use(
    http.get(apiPath(`/orders/${ORDER_ID}`), () =>
      HttpResponse.json({
        data: {
          ...base,
          orderNumber: 'ORD-20261227-004',
          // The API labels are Indonesian whatever the shopper's language is.
          statusLabel: 'Dibayar',
          items: [{ ...base.items[0], productSlug: 'kaos-hitam', variantId: 'size-l' }],
          ...overrides,
        },
      }),
    ),
    http.get(apiPath('/products/kaos-hitam'), () =>
      HttpResponse.json({
        data: {
          id: 'p1',
          title: 'Kaos Hitam',
          slug: 'kaos-hitam',
          price: 1,
          inStock: true,
          stock: 1,
          images: [],
          variants: [{ id: 'size-l', sku: 'L', price: 1, stock: 1, attributes: { size: 'L' } }],
        },
      }),
    ),
  );
}

describe('order detail', () => {
  it('shows words instead of codes, in the language of the page', async () => {
    serveOrder({ status: 'paid', payment: { method: 'bank_transfer', status: 'paid' } });
    renderWithIntl(<OrderDetailPage />, { locale: 'en' });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'ORD-20261227-004' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Bank Transfer')).toBeInTheDocument();
    expect(screen.getAllByText('Paid').length).toBeGreaterThan(0);
    expect(screen.queryByText(/bank_transfer|Dibayar/)).not.toBeInTheDocument();
  });

  it('names the variant that was ordered', async () => {
    serveOrder({ status: 'paid' });
    renderWithIntl(<OrderDetailPage />);
    expect(await screen.findByText('L')).toBeInTheDocument();
  });

  it('uses a short reference for an old order without a number', async () => {
    serveOrder({ status: 'delivered', orderNumber: null });
    renderWithIntl(<OrderDetailPage />);
    expect(await screen.findByRole('heading', { level: 1, name: '713FE408' })).toBeInTheDocument();
  });

  it('offers tracking for a shipped order and a return for one that can be returned', async () => {
    serveOrder({ status: 'shipped' });
    renderWithIntl(<OrderDetailPage />);

    expect(await screen.findByRole('link', { name: 'Lacak pengiriman' })).toHaveAttribute(
      'href',
      `/order/tracking/${ORDER_ID}`,
    );
    expect(screen.getByRole('link', { name: 'Ajukan pengembalian' })).toHaveAttribute(
      'href',
      `/returns?orderId=${ORDER_ID}`,
    );
  });
});

describe('order confirmation', () => {
  it('counts down to the payment deadline the API sends', async () => {
    serveOrder({
      status: 'pending_payment',
      createdAt: new Date().toISOString(),
      payment: {
        method: 'bank_transfer',
        status: 'pending',
        paymentUrl: 'https://pay.example/1',
        expiryAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      },
    });
    renderWithIntl(<OrderConfirmationPage />);

    expect(await screen.findByText(/Sisa waktu pembayaran/)).toHaveTextContent(/00:(10|09):/);
    expect(screen.getByRole('link', { name: 'Bayar Sekarang' })).toHaveAttribute(
      'href',
      'https://pay.example/1',
    );
  });

  it('sends a long-pending order to the Help Center, not to an email address', async () => {
    serveOrder({ status: 'pending_payment', createdAt: '2026-01-01T00:00:00Z' });
    renderWithIntl(<OrderConfirmationPage />);

    const help = await screen.findByRole('link', { name: 'Hubungi Pusat Bantuan' });
    expect(help.getAttribute('href')).toContain(`/account/support?orderId=${ORDER_ID}`);
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
  });

  it('does not claim an order it cannot find was placed', async () => {
    server.use(
      http.get(apiPath(`/orders/${ORDER_ID}`), () =>
        HttpResponse.json({ error: { code: 'NOT_FOUND', message: 'x' } }, { status: 404 }),
      ),
    );
    renderWithIntl(<OrderConfirmationPage />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pesanan tidak ditemukan' }),
    ).toBeInTheDocument();
  });
});
