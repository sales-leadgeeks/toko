import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { apiClient, apiDownload, toast, nav } = vi.hoisted(() => ({
  apiClient: vi.fn(),
  apiDownload: vi.fn(),
  toast: vi.fn(),
  nav: { search: '', replace: vi.fn() },
}));

vi.mock('@/lib/api/apiClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/apiClient')>()),
  apiClient,
  apiDownload,
}));
vi.mock('@/shared/lib/download', () => ({ saveBlob: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/orders',
  useRouter: () => ({ push: vi.fn(), replace: nav.replace, prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock(
  '@/components/providers/AuthProvider',
  async () => (await import('../utils/admin-auth')).authProviderMock,
);
vi.mock('@/shared/ui/toast', () => ({ useToast: () => ({ toast }) }));

import { signInAs } from '../utils/admin-auth';

import OrdersPage from '@/app/(admin)/admin/orders/page';
import { adminKeys } from '@/entities/admin/keys';
import type { AdminOrder, AdminOrderDetail } from '@/entities/admin/types';
import { ApiClientError } from '@/lib/api/apiClient';

const ID = '17d45211-6b03-4918-965e-4bb1ada96128';
let order: AdminOrder;
let respond: (path: string, method: string) => unknown;

const detail = (): AdminOrderDetail => ({
  ...order,
  shippingAddress: { receiverName: 'Budi', phone: '0812', addressLine1: 'Jl. Sudirman 1' },
  shippingOption: { courier: 'jnt', service: 'EZ', etd: '2-3' },
  items: [
    {
      id: 'i1',
      title: 'Kaos Hitam',
      slug: 'kaos-hitam',
      qty: 2,
      unitPrice: 50000,
      subtotal: 100000,
    },
  ],
});

function renderPage(prepare?: (client: QueryClient) => void) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  prepare?.(client);
  return render(
    <QueryClientProvider client={client}>
      <OrdersPage />
    </QueryClientProvider>,
  );
}

const sent = (method: string) => apiClient.mock.calls.filter(([, init]) => init?.method === method);

describe('admin orders page', () => {
  beforeAll(() => {
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.setPointerCapture ??= () => undefined;
    Element.prototype.releasePointerCapture ??= () => undefined;
    Element.prototype.scrollIntoView ??= () => undefined;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    signInAs('owner');
    nav.search = '';
    order = {
      id: ID,
      orderNumber: 'ORD-1001',
      customerName: 'Budi',
      customerEmail: 'budi@example.com',
      status: 'PAID',
      paymentStatus: 'PAID',
      currency: 'IDR',
      total: 100000,
      subtotal: 100000,
      discount: 0,
      tax: 0,
      shipping: 0,
      itemsCount: 2,
      createdAt: '2026-10-12T10:00:00Z',
      updatedAt: '2026-10-12T10:00:00Z',
    };
    respond = () => ({});
    apiClient.mockImplementation(async (path: string, init: { method?: string } = {}) => {
      const method = init.method ?? 'GET';
      if (path === '/admin/orders/stats') throw new Error('not needed');
      if (path === `/admin/orders/${ID}`) return { data: detail() };
      if (method === 'GET') {
        return { data: [order], pagination: { page: 1, perPage: 20, totalItems: 1 } };
      }
      return respond(path, method);
    });
  });

  async function chooseStatus(user: ReturnType<typeof userEvent.setup>, target: string) {
    await user.click(await screen.findByTestId('admin-order-status-select'));
    await user.click(await screen.findByTestId(`admin-order-status-option-${target}`));
  }

  it('asks before cancelling a paid order, then points to the refund page', async () => {
    const user = userEvent.setup();
    respond = () => {
      order = { ...order, status: 'CANCELLED' };
    };
    renderPage();
    await chooseStatus(user, 'CANCELLED');
    expect(screen.getByRole('dialog')).toHaveTextContent('Dana pelanggan harus dikembalikan');
    expect(sent('PATCH')).toHaveLength(0);
    await user.click(screen.getByTestId('order-status-confirm'));

    const notice = await screen.findByTestId('refund-needed-notice');
    expect(notice).toHaveTextContent('ORD-1001');
    expect(within(notice).getByRole('link')).toHaveAttribute('href', '/admin/refunds');
    expect(sent('PATCH')[0]).toEqual([
      `/admin/orders/${ID}/status`,
      expect.objectContaining({ body: '{"status":"CANCELLED"}' }),
    ]);
    // The list row says so too, for everyone who opens it later.
    expect(await screen.findByText('Perlu pengembalian dana')).toBeInTheDocument();
  });

  it('tells staff who cannot refund to ask a manager', async () => {
    signInAs('fulfillment');
    order = { ...order, status: 'CANCELLED' };
    nav.search = `order=${ID}`;
    renderPage();
    const notice = await screen.findByTestId('refund-needed-notice');
    expect(notice).toHaveTextContent('Minta manajer');
    expect(within(notice).queryByRole('link')).not.toBeInTheDocument();
  });

  it('confirms a manual payment with a note', async () => {
    const user = userEvent.setup();
    order = { ...order, status: 'PENDING_PAYMENT', paymentStatus: 'PENDING' };
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Konfirmasi pembayaran ORD-1001' }));
    await user.type(screen.getByLabelText('Catatan (opsional)'), 'BCA 10.15');
    await user.click(screen.getByTestId('confirm-payment-submit'));
    await waitFor(() => expect(sent('POST')).toHaveLength(1));
    expect(sent('POST')[0]).toEqual([
      `/admin/orders/${ID}/confirm-payment`,
      expect.objectContaining({ body: '{"note":"BCA 10.15"}' }),
    ]);
  });

  it('creates a shipment with the courier the customer chose', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Buat pengiriman untuk ORD-1001' }));
    expect(await screen.findByText(/Pilihan pelanggan saat checkout: J&T EZ/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Buat pengiriman' }));
    expect(screen.getByLabelText('Nomor resi')).toHaveAccessibleDescription('Isi nomor resi.');
    expect(sent('POST')).toHaveLength(0);

    respond = () => {
      throw new ApiClientError('shipment already exists', 'ALREADY_EXISTS', 409);
    };
    await user.type(screen.getByLabelText('Nomor resi'), ' JT001 ');
    await user.click(screen.getByRole('button', { name: 'Buat pengiriman' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('sudah punya pengiriman');
    expect(sent('POST')[0]).toEqual([
      `/admin/orders/${ID}/shipment`,
      expect.objectContaining({ body: '{"courier":"J&T","trackingNumber":"JT001"}' }),
    ]);
  });

  it('opens the order from the link and downloads its invoice', async () => {
    const user = userEvent.setup();
    apiDownload.mockResolvedValue({ blob: new Blob(['%PDF']), filename: 'INV-2026-000001.pdf' });
    nav.search = `order=${ID}`;
    renderPage();
    const dialog = await screen.findByRole('dialog', { name: 'Pesanan ORD-1001' });
    expect(await within(dialog).findByText('Jl. Sudirman 1')).toBeInTheDocument();
    await user.click(within(dialog).getByTestId('admin-order-invoice'));
    await waitFor(() =>
      expect(apiDownload).toHaveBeenCalledWith(
        `/admin/orders/${ID}/invoice`,
        expect.objectContaining({ requiresAuth: true }),
      ),
    );
  });

  it('sends the date filter as whole WIB days', async () => {
    nav.search = 'status=PAID&from=2026-11-30&to=2026-11-30';
    renderPage();
    await screen.findByTestId('admin-order-row');
    const [path] = apiClient.mock.calls.find(([p]) => String(p).includes('page=1'))!;
    expect(Object.fromEntries(new URL(path, 'http://x').searchParams)).toEqual({
      page: '1',
      limit: '20',
      status: 'PAID',
      startDate: '2026-11-29T17:00:00.000Z',
      endDate: '2026-11-30T17:00:00.000Z',
    });
  });

  it('is read-only for an analyst', async () => {
    signInAs('analyst');
    renderPage();
    await screen.findByTestId('admin-order-row');
    expect(screen.queryByTestId('admin-order-status-select')).not.toBeInTheDocument();
    expect(screen.queryByTestId('admin-order-create-shipment')).not.toBeInTheDocument();
    expect(screen.getByTestId('admin-orders-export')).toBeInTheDocument();
  });

  const searchField = () => screen.getByRole('textbox', { name: /cari/i });
  const listSearches = () =>
    apiClient.mock.calls
      .map(([path]) => String(path))
      .filter((path) => path.startsWith('/admin/orders?'))
      .map((path) => new URL(path, 'http://x').searchParams.get('search'));

  it('keeps an email address that is searched for out of the URL', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId('admin-order-row');
    await user.type(searchField(), 'budi@example.com');

    await waitFor(() => expect(listSearches().at(-1)).toBe('budi@example.com'));
    expect(JSON.stringify(nav.replace.mock.calls)).not.toContain('@');
    expect(searchField()).toHaveValue('budi@example.com');
  });

  it('shows the orders of a customer by id, without the address in the link', async () => {
    const answer = apiClient.getMockImplementation()!;
    apiClient.mockImplementation(async (path: string, init) =>
      path.startsWith('/admin/customers')
        ? { data: [{ id: 'c1', name: 'Budi', email: 'budi@example.com' }] }
        : answer(path, init),
    );
    nav.search = 'customer=c1';
    renderPage();

    await screen.findByTestId('admin-order-row');
    expect(searchField()).toHaveValue('budi@example.com');
    await waitFor(() => expect(listSearches().at(-1)).toBe('budi@example.com'));
    expect(JSON.stringify(nav.replace.mock.calls)).not.toContain('@');
  });

  it('asks for the first page of a search by email address', async () => {
    const user = userEvent.setup();
    nav.search = 'page=3';
    renderPage();
    await screen.findByTestId('admin-order-row');
    await user.type(searchField(), 'budi@example.com');
    await waitFor(() => expect(nav.replace).toHaveBeenCalled());
    expect(nav.replace.mock.calls.at(-1)![0]).not.toMatch(/page=|@/);
  });

  it('steps back from a page past the end', async () => {
    const answer = apiClient.getMockImplementation()!;
    apiClient.mockImplementation(async (path: string, init) =>
      path.startsWith('/admin/orders?')
        ? { data: [], pagination: { page: 3, perPage: 20, totalItems: 25 } }
        : answer(path, init),
    );
    nav.search = 'page=3&status=PAID';
    renderPage();
    await waitFor(() =>
      expect(nav.replace.mock.calls.at(-1)?.[0]).toMatch(/status=PAID&page=2|page=2&status=PAID/),
    );
  });

  it('keeps the customer in the URL when the customers are already known', async () => {
    nav.search = 'customer=c1';
    renderPage((client) =>
      client.setQueryData(adminKeys.customers(), [
        { id: 'c1', name: 'Budi', email: 'budi@example.com' },
      ]),
    );
    await waitFor(() => expect(listSearches().at(-1)).toBe('budi@example.com'));
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it('does not cancel an order that was paid after the list was loaded', async () => {
    const user = userEvent.setup();
    order = { ...order, status: 'PENDING_PAYMENT', paymentStatus: 'PENDING' };
    renderPage();
    await chooseStatus(user, 'CANCELLED');
    order = { ...order, status: 'PAID', paymentStatus: 'PAID' };
    await user.click(screen.getByTestId('order-status-confirm'));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ description: expect.stringMatching(/sudah berubah/) }),
      ),
    );
    expect(sent('PATCH')).toHaveLength(0);
  });

  it('refuses the cancellation when the row turned paid behind the open question', async () => {
    const user = userEvent.setup();
    order = { ...order, status: 'PENDING_PAYMENT', paymentStatus: 'PENDING' };
    let client!: QueryClient;
    renderPage((created) => (client = created));
    await chooseStatus(user, 'CANCELLED');
    const question = screen.getByRole('dialog');
    expect(question).toHaveTextContent('Pesanan belum dibayar');

    // The list reloads on its own, for example when it was opened from an old answer.
    order = { ...order, status: 'PAID', paymentStatus: 'PAID' };
    await act(() => client.invalidateQueries({ queryKey: ['admin', 'orders'] }));
    expect(await screen.findByText('Lunas')).toBeInTheDocument();
    await user.click(screen.getByTestId('order-status-confirm'));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ description: expect.stringMatching(/sudah berubah/) }),
      ),
    );
    expect(sent('PATCH')).toHaveLength(0);
  });
});
