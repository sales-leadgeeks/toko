import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import CheckoutFailedPage from '@/app/(storefront)/checkout/failed/page';
import CheckoutSuccessPage from '@/app/(storefront)/checkout/success/page';
import { buildOrderDetail } from '@/mocks/factories/order';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const nav = vi.hoisted(() => ({ query: '', replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  usePathname: () => '/checkout/success',
  useRouter: () => ({ push: vi.fn(), replace: nav.replace }),
  useSearchParams: () => new URLSearchParams(nav.query),
}));

const ORDER_ID = '72eddae7-9ee9-4c73-914b-15c9ad0be488';

function serveOrder(status: string) {
  server.use(
    http.get(apiPath(`/orders/${ORDER_ID}`), () =>
      HttpResponse.json({
        data: {
          ...buildOrderDetail(ORDER_ID),
          orderNumber: 'ORD-20261227-006',
          status,
          payment: { method: 'bank_transfer', status: 'pending' },
        },
      }),
    ),
  );
}

beforeEach(() => {
  nav.query = `orderId=${ORDER_ID}`;
});

describe('checkout success page', () => {
  it('confirms the payment of a paid order by its number', async () => {
    serveOrder('paid');
    renderWithIntl(<CheckoutSuccessPage />, { locale: 'en' });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Payment successful' }),
    ).toBeInTheDocument();
    expect(screen.getByText('ORD-20261227-006')).toBeInTheDocument();
    expect(screen.getByText('Bank Transfer')).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(ORDER_ID))).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View order details' })).toHaveAttribute(
      'href',
      `/order/confirmation/${ORDER_ID}`,
    );
  });

  it('does not claim a payment the store has not received', async () => {
    serveOrder('pending_payment');
    renderWithIntl(<CheckoutSuccessPage />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pembayaran belum kami terima' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Pembayaran berhasil')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lanjutkan pembayaran' })).toBeInTheDocument();
  });

  it('finds the order on the address the payment provider sends the customer to', async () => {
    nav.query = `order_id=${ORDER_ID}&status_code=200&transaction_status=settlement`;
    serveOrder('paid');
    renderWithIntl(<CheckoutSuccessPage />, { locale: 'en' });
    expect(await screen.findByText('ORD-20261227-006')).toBeInTheDocument();
  });

  it('does not claim success without an order', () => {
    nav.query = '';
    renderWithIntl(<CheckoutSuccessPage />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Pesanan tidak ditemukan' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lihat pesanan saya' })).toHaveAttribute(
      'href',
      '/account/orders',
    );
  });
});

describe('checkout failed page', () => {
  it('explains the outcome in words and offers to pay again', async () => {
    nav.query = `orderId=${ORDER_ID}&status=EXPIRED`;
    serveOrder('pending_payment');
    renderWithIntl(<CheckoutFailedPage />, { locale: 'en' });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Payment not successful' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Payment for order/)).toHaveTextContent(
      'Payment for order ORD-20261227-006: deadline passed.',
    );
    expect(screen.getByRole('link', { name: 'Try paying again' })).toHaveAttribute(
      'href',
      `/checkout/review?orderId=${ORDER_ID}`,
    );
    // Help goes to the Help Center, with the order already chosen.
    expect(
      screen.getByRole('link', { name: 'Contact the Help Center' }).getAttribute('href'),
    ).toContain(`/account/support?orderId=${ORDER_ID}`);
  });

  it('does not offer to pay an order that is closed', async () => {
    nav.query = `orderId=${ORDER_ID}&status=EXPIRED`;
    serveOrder('expired');
    renderWithIntl(<CheckoutFailedPage />);

    expect(await screen.findByText(/tidak bisa dibayar lagi/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Coba bayar lagi' })).not.toBeInTheDocument();
  });

  it('leads to the confirmation once the payment arrives', async () => {
    serveOrder('paid');
    renderWithIntl(<CheckoutFailedPage />, { locale: 'en' });
    await waitFor(() =>
      expect(nav.replace).toHaveBeenCalledWith(`/checkout/success?orderId=${ORDER_ID}`),
    );
    expect(screen.queryByText(/not successful|can no longer be paid/i)).not.toBeInTheDocument();
  });
});
