import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PrivacyPage from '@/app/(storefront)/account/privacy/page';
import { setAccessToken } from '@/lib/api/apiClient';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';
import { consentStatus, saveConsentChoices, setAccountConsent } from '@/shared/consent/store';

const { toast, replace, endSession, saveBlob } = vi.hoisted(() => ({
  toast: vi.fn(),
  replace: vi.fn(),
  endSession: vi.fn(),
  saveBlob: vi.fn(),
}));

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ replace }),
}));
vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    isLoading: false,
    user: { id: 'user-1', email: 'jane@shop.id', name: 'Jane' },
  }),
}));
vi.mock('@/shared/ui/toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/shared/lib/download', () => ({ saveBlob }));
vi.mock('@/lib/api/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/session')>()),
  endSession,
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PrivacyPage />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

describe('account privacy page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAccessToken('mock-access-token');
    document.cookie = `mockSessionId=${crypto.randomUUID()}; Path=/`;
  });

  it('saves only what was changed and applies it to consent at once', async () => {
    saveConsentChoices({ analytics: true, personalization: true });
    setAccountConsent({ analytics: true, personalization: true });
    const saved = vi.fn();
    server.use(
      http.put(apiPath('/users/me/privacy'), async ({ request }) => {
        const body = await request.json();
        saved(body);
        return HttpResponse.json({ data: body });
      }),
    );
    const user = renderPage();

    await user.click(await screen.findByRole('switch', { name: 'Analitik' }));
    await user.click(screen.getByRole('button', { name: 'Simpan Perubahan' }));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'success' })),
    );
    expect(saved).toHaveBeenCalledWith({
      marketingEmails: true,
      orderUpdates: true,
      securityAlerts: true,
      profileVisibility: 'private',
      dataProcessing: true,
      analyticsTracking: false,
    });
    expect(consentStatus('analytics')).toBe('refused');
    expect(consentStatus('personalization')).toBe('granted');
  });

  it('keeps the changes when saving fails', async () => {
    server.use(
      http.put(apiPath('/users/me/privacy'), () => HttpResponse.json({}, { status: 500 })),
    );
    const user = renderPage();

    const marketing = await screen.findByRole('switch', { name: 'Email pemasaran' });
    await user.click(marketing);
    await user.click(screen.getByRole('button', { name: 'Simpan Perubahan' }));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          variant: 'destructive',
          description: 'Terjadi gangguan di server kami. Silakan coba lagi nanti.',
        }),
      ),
    );
    expect(marketing).not.toBeChecked();
  });

  it('shows no switches it could not load, and offers a retry', async () => {
    server.use(
      http.get(apiPath('/users/me/privacy'), () => HttpResponse.json({}, { status: 503 }), {
        once: true,
      }),
    );
    const user = renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Gagal memuat preferensi privasi');
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByRole('switch', { name: 'Email pemasaran' })).toBeChecked();
  });

  it('downloads the data export as a JSON file', async () => {
    const user = renderPage();
    await user.click(screen.getByRole('button', { name: /Unduh Data Saya/ }));

    await waitFor(() => expect(saveBlob).toHaveBeenCalled());
    const [blob, name] = saveBlob.mock.calls[0] as [Blob, string];
    expect(blob.type).toBe('application/json');
    expect(name).toMatch(/^toko-data-export-\d{4}-\d{2}-\d{2}\.json$/);
  });

  it('deletes the account only after the email is typed, then signs out', async () => {
    const user = renderPage();
    await user.click(screen.getByRole('button', { name: /Hapus Akun/ }));

    expect(screen.getByRole('dialog', { name: 'Hapus akun secara permanen?' })).toHaveTextContent(
      'tidak dapat dibatalkan',
    );
    const confirm = screen.getByRole('button', { name: 'Hapus Akun Saya' });
    expect(confirm).toBeDisabled();
    await user.type(
      screen.getByLabelText('Ketik jane@shop.id untuk mengonfirmasi'),
      'jane@shop.id',
    );
    await user.click(confirm);

    await waitFor(() => expect(endSession).toHaveBeenCalledWith('signed-out'));
    expect(replace).toHaveBeenCalledWith('/');
  });

  it('keeps the account and the session when deleting fails', async () => {
    server.use(http.delete(apiPath('/users/me'), () => HttpResponse.json({}, { status: 500 })));
    const user = renderPage();
    await user.click(screen.getByRole('button', { name: /Hapus Akun/ }));
    const input = screen.getByLabelText('Ketik jane@shop.id untuk mengonfirmasi');
    await user.type(input, 'jane@shop.id');
    await user.click(screen.getByRole('button', { name: 'Hapus Akun Saya' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Gagal menghapus akun.');
    expect(input).toHaveValue('jane@shop.id');
    expect(endSession).not.toHaveBeenCalled();
  });
});
