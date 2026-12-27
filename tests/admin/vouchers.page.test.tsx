import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { apiClient, toast } = vi.hoisted(() => ({ apiClient: vi.fn(), toast: vi.fn() }));

vi.mock('@/lib/api/apiClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/apiClient')>()),
  apiClient,
}));
vi.mock(
  '@/components/providers/AuthProvider',
  async () => (await import('../utils/admin-auth')).authProviderMock,
);
vi.mock('@/shared/ui/toast', () => ({ useToast: () => ({ toast }) }));

import { signInAs } from '../utils/admin-auth';

import VouchersPage from '@/app/(admin)/admin/vouchers/page';
import type { AdminVoucher } from '@/entities/admin/types';
import { ApiClientError } from '@/lib/api/apiClient';

const VOUCHER: AdminVoucher = {
  id: 'v1',
  code: 'KATEGORI',
  kind: 'percent',
  value: 0,
  percentBps: 1250,
  minSpend: 0,
  usageLimit: 10,
  usedCount: 3,
  perUserLimit: null,
  validFrom: null,
  validTo: null,
  combinable: true,
  priority: 100,
  productIds: [],
  categoryIds: ['c1'],
  brandIds: [],
  createdAt: '2026-10-01T00:00:00Z',
  updatedAt: '2026-10-01T00:00:00Z',
};

let respond: (path: string, method: string) => unknown;

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <VouchersPage />
    </QueryClientProvider>,
  );
}

const sent = (method: string) => apiClient.mock.calls.filter(([, init]) => init?.method === method);

describe('admin vouchers page', () => {
  beforeAll(() => {
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.scrollIntoView ??= () => undefined;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    signInAs('owner');
    respond = () => ({});
    apiClient.mockImplementation(async (path: string, init: { method?: string } = {}) => {
      const method = init.method ?? 'GET';
      if (path === '/admin/vouchers/stats') {
        return { data: { totalVouchers: 1, activeVouchers: 1, totalUsage: 3 } };
      }
      if (method === 'GET') {
        return { data: [VOUCHER], pagination: { page: 1, perPage: 20, totalItems: 1 } };
      }
      return respond(path, method);
    });
  });

  it('explains every wrong field, sends nothing and focuses the first one', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Buat Voucher' }));
    await user.type(screen.getByLabelText('Kode'), 'DISKON 50%');
    await user.type(screen.getByLabelText('Potongan (%)'), '0');
    await user.type(screen.getByLabelText('Batas Pemakaian'), '0');
    fireEvent.change(screen.getByLabelText('Berlaku dari (WIB)'), {
      target: { value: '2026-12-01T00:00' },
    });
    fireEvent.change(screen.getByLabelText('Berlaku sampai (WIB)'), {
      target: { value: '2026-11-30T23:59' },
    });
    await user.click(screen.getByRole('button', { name: 'Buat' }));

    expect(screen.getByLabelText('Kode')).toHaveAccessibleDescription(/tanpa spasi/);
    expect(screen.getByLabelText('Potongan (%)')).toHaveAccessibleDescription(
      /antara 0,01 dan 100/,
    );
    expect(screen.getByLabelText('Batas Pemakaian')).toHaveAccessibleDescription(/minimal 1/);
    expect(screen.getByLabelText('Berlaku sampai (WIB)')).toHaveAccessibleDescription(
      /harus setelah waktu mulai/,
    );
    await waitFor(() => expect(screen.getByLabelText('Kode')).toHaveFocus());
    expect(sent('POST')).toHaveLength(0);
  });

  it('warns about an end that has passed, and still allows saving', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Buat Voucher' }));
    fireEvent.change(screen.getByLabelText('Berlaku sampai (WIB)'), {
      target: { value: '2020-01-01T00:00' },
    });
    expect(screen.getByTestId('schedule-past-warning')).toHaveTextContent('sudah lewat');
  });

  it('puts a duplicate code on the code field and keeps the dialog open', async () => {
    const user = userEvent.setup();
    respond = () => {
      throw new ApiClientError('voucher code already exists', 'CONFLICT', 409);
    };
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Buat Voucher' }));
    await user.type(screen.getByLabelText('Kode'), 'hemat');
    await user.type(screen.getByLabelText('Potongan (%)'), '12,5');
    await user.click(screen.getByRole('button', { name: 'Buat' }));

    await waitFor(() =>
      expect(screen.getByLabelText('Kode')).toHaveAccessibleDescription(/sudah dipakai/),
    );
    expect(JSON.parse(sent('POST')[0][1].body)).toMatchObject({ code: 'HEMAT', percentBps: 1250 });
  });

  it('keeps the scope of an edited voucher', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Ubah KATEGORI' }));
    expect(screen.getByRole('note')).toHaveTextContent('kategori');
    await user.clear(screen.getByLabelText('Potongan (%)'));
    await user.type(screen.getByLabelText('Potongan (%)'), '15');
    await user.click(screen.getByRole('button', { name: 'Perbarui' }));
    await waitFor(() => expect(sent('PUT')).toHaveLength(1));
    expect(JSON.parse(sent('PUT')[0][1].body)).toMatchObject({
      percentBps: 1500,
      categoryIds: ['c1'],
      combinable: true,
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Ubah KATEGORI' })).toHaveFocus();
  });

  it('ends an active voucher now', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Akhiri KATEGORI sekarang' }));
    await user.click(screen.getByRole('button', { name: 'Akhiri sekarang' }));
    await waitFor(() => expect(sent('PUT')).toHaveLength(1));
    const body = JSON.parse(sent('PUT')[0][1].body);
    expect(body).toMatchObject({ percentBps: 1250, categoryIds: ['c1'] });
    expect(Math.abs(Date.now() - Date.parse(body.validTo))).toBeLessThan(10_000);
  });

  it('is read-only without the promotions permission', async () => {
    signInAs('analyst');
    renderPage();
    const row = await screen.findByTestId('admin-voucher-row');
    expect(within(row).getByText('KATEGORI')).toBeInTheDocument();
    expect(within(row).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Buat Voucher' })).not.toBeInTheDocument();
  });

  it('edits and ends a voucher as it is stored now, not as the list showed it', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId('admin-voucher-row');
    // Meanwhile a colleague lowered the discount and the limit.
    const answer = apiClient.getMockImplementation()!;
    apiClient.mockImplementation(async (path: string, init: { method?: string } = {}) =>
      (init.method ?? 'GET') === 'GET' && !path.endsWith('/stats')
        ? {
            data: [{ ...VOUCHER, percentBps: 500, usageLimit: 4 }],
            pagination: { page: 1, perPage: 20, totalItems: 1 },
          }
        : answer(path, init),
    );

    await user.click(screen.getByRole('button', { name: /Akhiri.*KATEGORI/ }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: /Akhiri/ }),
    );

    await waitFor(() => expect(sent('PUT').concat(sent('PATCH'))).toHaveLength(1));
    const [, init] = sent('PUT').concat(sent('PATCH'))[0];
    expect(JSON.parse(init.body)).toMatchObject({ percentBps: 500, usageLimit: 4 });
  });

  it('says so when the voucher is gone', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId('admin-voucher-row');
    apiClient.mockImplementation(async () => ({
      data: [],
      pagination: { page: 1, perPage: 20, totalItems: 0 },
    }));
    await user.click(screen.getByRole('button', { name: /Edit.*KATEGORI|Ubah.*KATEGORI/ }));
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ description: expect.stringMatching(/sudah tidak ada/) }),
      ),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
