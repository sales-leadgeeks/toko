import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import ReturnsPage from '@/app/(storefront)/returns/page';
import { buildOrderDetail } from '@/mocks/factories/order';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const nav = vi.hoisted(() => ({ query: '' }));

vi.mock('next/navigation', () => ({
  usePathname: () => '/returns',
  useSearchParams: () => new URLSearchParams(nav.query),
}));
vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'user-1' } }),
}));

const NONE = /Belum ada pesanan yang bisa dikembalikan/;

function serveOrders(answer: () => Response) {
  server.use(http.get(apiPath('/orders'), answer));
}

const emptyList = () =>
  HttpResponse.json({ data: [], pagination: { page: 1, perPage: 100, totalItems: 0 } });

describe('the return form', () => {
  beforeEach(() => {
    nav.query = '';
  });

  it('does not claim there is nothing to return when the orders cannot be loaded', async () => {
    let isDown = true;
    serveOrders(() =>
      isDown
        ? HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 })
        : emptyList(),
    );
    renderWithIntl(<ReturnsPage />);

    expect(await screen.findByText('Pesanan Anda belum bisa dimuat.')).toBeInTheDocument();
    expect(screen.queryByText(NONE)).not.toBeInTheDocument();

    isDown = false;
    await userEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByText(NONE)).toBeInTheDocument();
  });

  it('offers the order it was opened for, also when that is not among the latest', async () => {
    nav.query = 'orderId=order-status-delivered';
    serveOrders(emptyList);
    server.use(
      http.get(apiPath('/orders/:orderId'), ({ params }) =>
        HttpResponse.json({
          data: { ...buildOrderDetail(String(params.orderId)), orderNumber: 'ORD-OLD' },
        }),
      ),
    );
    renderWithIntl(<ReturnsPage />);

    await waitFor(() =>
      expect(screen.getByLabelText('Pesanan')).toHaveValue('order-status-delivered'),
    );
    expect(screen.getByRole('option', { name: /ORD-OLD/ })).toBeInTheDocument();
  });
});
