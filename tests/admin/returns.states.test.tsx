import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  listReturns: vi.fn(),
  updateReturn: vi.fn(),
  refundReturn: vi.fn(),
}));

vi.mock('@/lib/api/services/customerOperations', () => ({ adminOperationsApi: api }));

vi.mock(
  '@/components/providers/AuthProvider',
  async () => (await import('../utils/admin-auth')).authProviderMock,
);
vi.mock('@/shared/ui/toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { signInAs } from '../utils/admin-auth';

import AdminReturnsPage from '@/app/(admin)/admin/returns/page';
import type { AdminReturn } from '@/entities/admin/types';
import { ApiClientError } from '@/lib/api/apiClient';

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(<AdminReturnsPage />, { wrapper });
}

const sampleReturn = {
  id: 'ret-1',
  orderId: 'order-1',
  status: 'REQUESTED' as const,
  reason: 'Damaged',
  createdAt: '2026-01-01T00:00:00Z',
};

describe('admin returns page states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signInAs('owner');
  });

  it('shows the loading state while returns are pending', () => {
    api.listReturns.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByTestId('admin-loading')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('shows the error state and recovers when retry succeeds', async () => {
    api.listReturns.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce([sampleReturn]);
    renderPage();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveAttribute('data-testid', 'admin-error');

    await userEvent.click(within(alert).getByTestId('admin-error-retry'));

    await waitFor(() => expect(screen.queryByTestId('admin-error')).not.toBeInTheDocument());
    expect(api.listReturns).toHaveBeenCalledTimes(2);
    expect(await screen.findByText(sampleReturn.reason)).toBeInTheDocument();
  });

  it('shows the empty state when there are no returns', async () => {
    api.listReturns.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByTestId('admin-empty')).toBeInTheDocument();
  });

  it('updates a return status and refetches the list', async () => {
    api.listReturns.mockResolvedValue([sampleReturn]);
    api.updateReturn.mockResolvedValue({ ...sampleReturn, status: 'APPROVED' });
    renderPage();

    await screen.findByText(sampleReturn.reason);
    // Status buttons carry a locale-independent test id (their label is translated).
    await userEvent.click(screen.getByTestId('admin-return-status-APPROVED'));

    await waitFor(() => expect(api.updateReturn).toHaveBeenCalledWith('ret-1', 'APPROVED'));
    // For the page, just before the change, and to show its result.
    await waitFor(() => expect(api.listReturns).toHaveBeenCalledTimes(3));
  });

  it("does not undo a colleague's later step", async () => {
    api.listReturns.mockResolvedValue([sampleReturn]);
    renderPage();
    await screen.findByText(sampleReturn.reason);
    api.listReturns.mockResolvedValue([{ ...sampleReturn, status: 'RECEIVED' }]);
    await userEvent.click(screen.getByTestId('admin-return-status-REJECTED'));
    await userEvent.click(screen.getByTestId('admin-return-confirm'));

    await waitFor(() => expect(api.listReturns).toHaveBeenCalledTimes(3));
    expect(api.updateReturn).not.toHaveBeenCalled();
  });

  const refund = (patch: Partial<NonNullable<AdminReturn['refund']>>) => ({
    id: 'rf-1',
    status: 'PENDING',
    amount: 150000,
    providerRef: '',
    settled: false,
    createdAt: '2026-01-02T00:00:00Z',
    providerStatus: null,
    attempt: 0,
    ...patch,
  });

  it('shows a short order reference that links to the order, never the full id', async () => {
    const orderId = '17d45211-6b03-4918-965e-4bb1ada96128';
    api.listReturns.mockResolvedValue([{ ...sampleReturn, orderId }]);
    renderPage();
    const link = await screen.findByRole('link', { name: 'Pesanan #17D45211' });
    expect(link).toHaveAttribute('href', `/admin/orders?order=${orderId}`);
    expect(document.body).not.toHaveTextContent(orderId);
  });

  it('confirms a rejection before sending it', async () => {
    api.listReturns.mockResolvedValue([sampleReturn]);
    api.updateReturn.mockResolvedValue({});
    renderPage();
    await userEvent.click(await screen.findByTestId('admin-return-status-REJECTED'));
    expect(api.updateReturn).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId('admin-return-confirm'));
    await waitFor(() => expect(api.updateReturn).toHaveBeenCalledWith('ret-1', 'REJECTED'));
  });

  it('refunds part of an approved return with a reason', async () => {
    api.listReturns.mockResolvedValue([{ ...sampleReturn, status: 'APPROVED' }]);
    api.refundReturn.mockResolvedValue({});
    renderPage();
    await userEvent.click(await screen.findByTestId('admin-return-refund'));
    await userEvent.type(screen.getByLabelText('Jumlah (Rp)'), '50000');
    await userEvent.type(screen.getByLabelText('Alasan (opsional)'), 'Cacat');
    await userEvent.click(screen.getByTestId('admin-return-refund-submit'));
    await waitFor(() =>
      expect(api.refundReturn).toHaveBeenCalledWith('ret-1', { amount: 50000, reason: 'Cacat' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('is sent once however often the button is pressed', async () => {
    api.listReturns.mockResolvedValue([{ ...sampleReturn, status: 'APPROVED' }]);
    api.refundReturn.mockReturnValue(new Promise(() => {}));
    renderPage();
    await userEvent.click(await screen.findByTestId('admin-return-refund'));
    const submit = screen.getByTestId('admin-return-refund-submit');
    await userEvent.dblClick(submit);
    expect(submit).toBeDisabled();
    expect(api.refundReturn).toHaveBeenCalledTimes(1);
  });

  it('explains a refund that is already in progress and holds further attempts back', async () => {
    api.listReturns.mockResolvedValue([{ ...sampleReturn, status: 'APPROVED' }]);
    api.refundReturn.mockRejectedValue(
      new ApiClientError(
        'a refund for this return is already in progress',
        'REFUND_IN_PROGRESS',
        409,
      ),
    );
    renderPage();
    await userEvent.click(await screen.findByTestId('admin-return-refund'));
    await userEvent.click(screen.getByTestId('admin-return-refund-submit'));
    expect(await screen.findByRole('alert')).toHaveTextContent('sedang diproses');
    expect(screen.getByTestId('admin-return-refund-submit')).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Batal' }));
    expect(screen.getByTestId('admin-return-refund')).toBeDisabled();
    expect(screen.getByText(/Coba lagi dalam satu menit/)).toBeInTheDocument();
  });

  it('only offers to resume a refund that is not settled', async () => {
    api.listReturns.mockResolvedValue([
      { ...sampleReturn, status: 'APPROVED', refund: refund({ providerStatus: 'UNKNOWN' }) },
    ]);
    api.refundReturn.mockResolvedValue({});
    renderPage();
    const resume = await screen.findByTestId('admin-return-refund');
    expect(resume).toHaveTextContent('Lanjutkan pengembalian dana');
    expect(screen.queryByTestId('admin-return-status-RECEIVED')).not.toBeInTheDocument();
    await userEvent.click(resume);
    expect(screen.queryByLabelText('Jumlah (Rp)')).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId('admin-return-refund-submit'));
    await waitFor(() => expect(api.refundReturn).toHaveBeenCalledWith('ret-1', {}));
  });

  it('lets support process a return but not send money', async () => {
    signInAs('support');
    api.listReturns.mockResolvedValue([{ ...sampleReturn, status: 'APPROVED' }]);
    renderPage();
    expect(await screen.findByTestId('admin-return-status-RECEIVED')).toBeEnabled();
    expect(screen.queryByTestId('admin-return-refund')).not.toBeInTheDocument();
    expect(screen.getByText(/oleh manajer atau admin toko/)).toBeInTheDocument();
  });
});
