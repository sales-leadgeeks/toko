import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import OrderHistoryPage from '@/app/(storefront)/account/orders/page';
import { setAccessToken } from '@/lib/api/apiClient';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const order = (index: number, overrides: Record<string, unknown> = {}) => ({
  id: `order-${index}`,
  orderNumber: `ORD-${index}`,
  status: 'paid',
  total: 100_000,
  currency: 'IDR',
  itemCount: 2,
  createdAt: '2026-12-27T08:00:00Z',
  ...overrides,
});

let requests: string[];

/** `total` orders, served in the pages the client asks for. */
function serveOrders(total: number, make = order) {
  server.use(
    http.get(apiPath('/orders'), ({ request }) => {
      const params = new URL(request.url).searchParams;
      requests.push(params.toString());
      const page = Number(params.get('page'));
      const limit = Number(params.get('limit'));
      const start = (page - 1) * limit;
      return HttpResponse.json({
        data: Array.from({ length: Math.max(0, Math.min(limit, total - start)) }, (_, i) =>
          make(start + i + 1),
        ),
        pagination: { page, perPage: limit, totalItems: total },
      });
    }),
  );
}

function pullDown() {
  const target = screen.getByText('ORD-1');
  fireEvent.touchStart(target, { touches: [{ clientY: 0 }] });
  fireEvent.touchMove(target, { touches: [{ clientY: 400 }] });
  fireEvent.touchEnd(target);
}

beforeEach(() => {
  requests = [];
  setAccessToken('token');
});

describe('order history', () => {
  it('adds the next page below the first and stops at the last', async () => {
    const user = userEvent.setup();
    serveOrders(23);
    renderWithIntl(<OrderHistoryPage />);

    expect(await screen.findByText('ORD-20')).toBeInTheDocument();
    expect(screen.queryByText('ORD-21')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Muat Lebih Banyak' }));

    expect(await screen.findByText('ORD-23')).toBeInTheDocument();
    expect(screen.getAllByText(/^ORD-/)).toHaveLength(23);
    expect(screen.queryByRole('button', { name: 'Muat Lebih Banyak' })).not.toBeInTheDocument();
    expect(requests).toEqual(['page=1&limit=20', 'page=2&limit=20']);
  });

  it('keeps the list when a refresh brings nothing new', async () => {
    serveOrders(1);
    renderWithIntl(<OrderHistoryPage />);
    await screen.findByText('ORD-1');

    pullDown();
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(screen.getByText('ORD-1')).toBeInTheDocument();
    expect(screen.queryByText('Belum ada pesanan')).not.toBeInTheDocument();
  });

  it('keeps the orders on screen when the next page fails', async () => {
    const user = userEvent.setup();
    serveOrders(23);
    renderWithIntl(<OrderHistoryPage />);
    await screen.findByText('ORD-20');

    server.use(http.get(apiPath('/orders'), () => HttpResponse.json({}, { status: 500 })));
    await user.click(screen.getByRole('button', { name: 'Muat Lebih Banyak' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Gagal memuat riwayat pesanan');
    expect(screen.getByText('ORD-1')).toBeInTheDocument();
  });

  it('offers to pay an unpaid order only', async () => {
    serveOrders(2, (index) => order(index, { status: index === 1 ? 'pending_payment' : 'paid' }));
    renderWithIntl(<OrderHistoryPage />);

    expect(await screen.findByRole('link', { name: 'Bayar' })).toHaveAttribute(
      'href',
      '/order/confirmation/order-1',
    );
    expect(screen.getAllByRole('link', { name: 'Detail' })).toHaveLength(2);
  });

  it('explains an empty history and a failure, and retries', async () => {
    const user = userEvent.setup();
    server.use(http.get(apiPath('/orders'), () => HttpResponse.json({}, { status: 500 })));
    renderWithIntl(<OrderHistoryPage />);

    expect(await screen.findByText('Gagal memuat riwayat pesanan')).toBeInTheDocument();
    serveOrders(0);
    await user.click(screen.getByRole('button', { name: 'Coba Lagi' }));
    expect(await screen.findByRole('heading', { name: 'Belum ada pesanan' })).toBeInTheDocument();
  });
});
