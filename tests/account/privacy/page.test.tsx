import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../../utils/renderWithIntl';

import PrivacyPage from '@/app/(storefront)/account/privacy/page';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const state = vi.hoisted(() => ({ isAuthenticated: true, hasPreferences: true }));
const toast = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({ usePathname: () => '/account/privacy' }));
vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => ({ isAuthenticated: state.isAuthenticated, isLoading: false }),
}));
vi.mock('@/shared/ui/toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/shared/config/api-capabilities', () => ({
  hasApiCapability: () => state.hasPreferences,
}));

beforeEach(() => {
  state.isAuthenticated = true;
  state.hasPreferences = true;
  toast.mockClear();
});

afterEach(() => vi.restoreAllMocks());

describe('account privacy page', () => {
  it('asks a signed-out visitor to sign in and come back', () => {
    state.isAuthenticated = false;
    renderWithIntl(<PrivacyPage />);

    expect(screen.getByRole('link', { name: 'Masuk' })).toHaveAttribute(
      'href',
      '/login?redirect=%2Faccount%2Fprivacy',
    );
    expect(screen.queryByRole('button', { name: 'Hapus akun' })).not.toBeInTheDocument();
  });

  it('names every switch, shows the saved values and saves a change', async () => {
    const saved: unknown[] = [];
    server.use(
      http.get(apiPath('/users/me/privacy'), () =>
        HttpResponse.json({
          data: {
            marketingEmails: false,
            orderUpdates: true,
            securityAlerts: true,
            profileVisibility: 'private',
            dataProcessing: true,
            analyticsTracking: true,
          },
        }),
      ),
      http.put(apiPath('/users/me/privacy'), async ({ request }) => {
        const body = await request.json();
        saved.push(body);
        return HttpResponse.json({ data: body });
      }),
    );
    const user = userEvent.setup();
    renderWithIntl(<PrivacyPage />);

    const promo = await screen.findByRole('switch', { name: 'Email promo' });
    expect(promo).not.toBeChecked();
    for (const control of screen.getAllByRole('switch')) expect(control).toHaveAccessibleName();

    await user.click(screen.getByRole('switch', { name: 'Analitik' }));
    await user.click(screen.getByRole('button', { name: 'Simpan Perubahan' }));

    await waitFor(() =>
      expect(saved).toEqual([
        expect.objectContaining({
          marketingEmails: false,
          analyticsTracking: false,
          profileVisibility: 'private',
        }),
      ]),
    );
  });

  it('hides the switches while the API does not act on them', () => {
    state.hasPreferences = false;
    renderWithIntl(<PrivacyPage />);

    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unduh data' })).toBeInTheDocument();
  });

  it('says what deleting the account does and lets the shopper back out', async () => {
    const deleted = vi.fn();
    server.use(
      http.delete(apiPath('/users/me'), () => {
        deleted();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderWithIntl(<PrivacyPage />);

    await user.click(screen.getByRole('button', { name: 'Hapus akun' }));
    const dialog = await screen.findByRole('dialog', { name: 'Hapus akun ini?' });
    expect(dialog).toHaveTextContent('Catatan pesanan disimpan');

    await user.click(within(dialog).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deleted).not.toHaveBeenCalled();
  });

  it('reports a failed deletion', async () => {
    server.use(
      http.delete(apiPath('/users/me'), () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
      ),
    );
    const user = userEvent.setup();
    renderWithIntl(<PrivacyPage />);

    await user.click(screen.getByRole('button', { name: 'Hapus akun' }));
    await user.click(await screen.findByRole('button', { name: 'Ya, hapus akun' }));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' })),
    );
  });
});
