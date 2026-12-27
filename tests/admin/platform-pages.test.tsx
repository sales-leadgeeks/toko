/** Audit log and webhook pages against the mock API. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock(
  '@/components/providers/AuthProvider',
  async () => (await import('../utils/admin-auth')).authProviderMock,
);
const toast = vi.hoisted(() => vi.fn());
vi.mock('@/shared/ui/toast', () => ({ useToast: () => ({ toast }) }));

import { signInAs } from '../utils/admin-auth';
import { renderWithIntl } from '../utils/renderWithIntl';

import AuditLogsPage from '@/app/(admin)/admin/audit-logs/page';
import WebhooksPage from '@/app/(admin)/admin/webhooks/page';
import { setAccessToken } from '@/lib/api/apiClient';
import { MOCK_ADMIN_TOKEN } from '@/mocks/fixtures';
import { resetMockState } from '@/mocks/resolvers/session';

function renderPage(page: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderWithIntl(page, { locale: 'en', wrapper });
}

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.setPointerCapture ??= () => undefined;
  Element.prototype.releasePointerCapture ??= () => undefined;
  Element.prototype.scrollIntoView ??= () => undefined;
});
beforeEach(() => {
  resetMockState();
  toast.mockReset();
  signInAs('owner', { platformAdmin: true });
  setAccessToken(MOCK_ADMIN_TOKEN);
});
afterEach(() => setAccessToken(null));

describe('audit log page', () => {
  it('pages, filters by kind of action and shows an entry', async () => {
    const user = userEvent.setup();
    renderPage(<AuditLogsPage />);
    expect(await screen.findAllByTestId('audit-log-row')).toHaveLength(25);
    expect(screen.getByText('30 entries')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getAllByTestId('audit-log-row')).toHaveLength(5));

    await user.click(screen.getByRole('combobox', { name: 'Kind of action' }));
    await user.click(await screen.findByRole('option', { name: 'Change (PATCH)' }));
    // Back on page 1 of the filtered list.
    await waitFor(() => expect(screen.getAllByTestId('audit-log-row')).toHaveLength(10));
    const [row] = screen.getAllByTestId('audit-log-row');
    expect(row).toHaveTextContent(/PATCH\/admin\/orders\/#[0-9A-F]{8}\/status/);

    await user.click(within(row).getByRole('button', { name: /^Details of/ }));
    expect(await screen.findByRole('dialog', { name: 'Entry details' })).toHaveTextContent(
      '203.0.113.7',
    );
  });
});

describe('webhooks page', () => {
  it('names topics and delivery statuses and only offers valid filters', async () => {
    const user = userEvent.setup();
    renderPage(<WebhooksPage />);
    expect(await screen.findByTestId('webhook-endpoint-row')).toHaveTextContent('Order paid');
    expect(await screen.findAllByTestId('webhook-delivery-row')).toHaveLength(2);

    await user.click(screen.getByRole('combobox', { name: 'Filter by status' }));
    await user.click(await screen.findByRole('option', { name: 'Failed for good' }));
    await waitFor(() => expect(screen.getAllByTestId('webhook-delivery-row')).toHaveLength(1));
    await user.click(
      within(screen.getByTestId('webhook-delivery-row')).getByRole('button', { name: 'Replay' }),
    );
    await waitFor(() => expect(screen.queryByTestId('webhook-delivery-row')).toBeNull());
  });

  it('runs a dead letter again', async () => {
    const user = userEvent.setup();
    renderPage(<WebhooksPage />);
    const row = await screen.findByTestId('dead-letter-row');
    expect(row).toHaveTextContent('Email');
    await user.click(within(row).getByRole('button', { name: 'Run again' }));
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: '1 job queued again', variant: 'success' }),
      ),
    );
    expect(await screen.findByText('No failed jobs.')).toBeInTheDocument();
  });
});
