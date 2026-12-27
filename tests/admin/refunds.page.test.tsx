import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AdminRefundsPage from '@/app/(admin)/admin/refunds/page';
import { setAccessToken } from '@/lib/api/apiClient';
import { MOCK_ADMIN_TOKEN } from '@/mocks/fixtures';
import { resetMockState } from '@/mocks/resolvers/session';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';
import { Toaster, useToast } from '@/shared/ui/toast';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/admin/refunds',
}));

vi.mock(
  '@/components/providers/AuthProvider',
  async () => (await import('../utils/admin-auth')).authProviderMock,
);

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminRefundsPage />
      <Toaster />
    </QueryClientProvider>,
  );
}

function rowFor(orderNumber: string) {
  const cell = screen.getByRole('link', { name: orderNumber });
  const row = cell.closest('tr');
  if (!row) throw new Error(`row for ${orderNumber} not found`);
  return row;
}

beforeEach(() => {
  resetMockState();
  setAccessToken(MOCK_ADMIN_TOKEN);
});

afterEach(() => {
  setAccessToken(null);
  const { result, unmount } = renderHook(() => useToast());
  act(() => result.current.dismiss());
  unmount();
});

describe('AdminRefundsPage', () => {
  it('lists every refund-needed payment with rupiah amounts', async () => {
    renderPage();

    expect(
      await screen.findByRole('link', { name: 'Pesanan ORD-20261001-0001' }),
    ).toBeInTheDocument();
    const first = rowFor('Pesanan ORD-20261001-0001');
    const second = rowFor('Pesanan ORD-20261002-0002');

    expect(within(first).getByText(/Rp\s?249\.000/)).toBeInTheDocument();
    expect(within(first).getByText('Dibatalkan')).toBeInTheDocument();
    expect(within(first).getByText('budi@example.com')).toBeInTheDocument();
    expect(within(second).getByText(/Rp\s?1\.500\.000/)).toBeInTheDocument();
    expect(within(second).getByText('Menunggu Pembayaran')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pesanan ORD-20261001-0001' })).toHaveAttribute(
      'href',
      '/admin/orders?order=b2e4d3c5-0000-4000-8000-000000000001',
    );
  });

  it('marks a payment refunded after confirmation and removes the row', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole('link', { name: 'Pesanan ORD-20261001-0001' });
    await user.click(
      within(rowFor('Pesanan ORD-20261001-0001')).getByRole('button', {
        name: 'Tandai sudah dikembalikan',
      }),
    );

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('ORD-20261001-0001')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Ya, sudah dikembalikan' }));

    expect(await screen.findByText('Dana ditandai sudah dikembalikan')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('link', { name: 'Pesanan ORD-20261001-0001' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('link', { name: 'Pesanan ORD-20261002-0002' })).toBeInTheDocument();
  });

  it('shows an error toast and keeps the row when the server answers 409', async () => {
    server.use(
      http.post(apiPath('/admin/payments/:paymentId/mark-refunded'), () =>
        HttpResponse.json(
          {
            error: {
              code: 'NOT_REFUNDABLE',
              message: 'payment is not in the refund-needed set',
            },
          },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole('link', { name: 'Pesanan ORD-20261001-0001' });
    await user.click(
      within(rowFor('Pesanan ORD-20261001-0001')).getByRole('button', {
        name: 'Tandai sudah dikembalikan',
      }),
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Ya, sudah dikembalikan',
      }),
    );

    expect(await screen.findByText('Gagal menandai pengembalian dana')).toBeInTheDocument();
    expect(screen.queryByText('Dana ditandai sudah dikembalikan')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pesanan ORD-20261001-0001' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pesanan ORD-20261002-0002' })).toBeInTheDocument();
  });

  it('renders the empty state when nothing needs a refund', async () => {
    server.use(
      http.get(apiPath('/admin/payments/refund-needed'), () =>
        HttpResponse.json({ data: [], pagination: { page: 1, perPage: 20, totalItems: 0 } }),
      ),
    );
    renderPage();

    expect(await screen.findByText('Tidak ada dana yang harus dikembalikan.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
