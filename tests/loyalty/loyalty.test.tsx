import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, delay, http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import { LoyaltyDashboard } from '@/entities/loyalty/ui/LoyaltyDashboard';
import { setAccessToken } from '@/lib/api/apiClient';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const { toast, capabilities } = vi.hoisted(() => ({
  toast: vi.fn(),
  capabilities: { enabled: true },
}));
vi.mock('@/shared/ui/toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/shared/config/api-capabilities', () => ({
  hasApiCapability: () => capabilities.enabled,
}));

function renderDashboard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderWithIntl(
    <QueryClientProvider client={client}>
      <LoyaltyDashboard />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const REWARD = { id: 'reward-1', name: 'Voucher Rp10.000', pointsCost: 500 };

function serve({ points = 1250, redeem }: { points?: number; redeem?: () => Response } = {}) {
  const keys: (string | null)[] = [];
  server.use(
    http.get(apiPath('/loyalty/profile'), () =>
      HttpResponse.json({
        user_id: 'u1',
        points,
        tier: 'silver',
        tier_progress: 6,
        lifetime_points: 1250,
        joined_at: '2026-01-05T00:00:00Z',
        next_tier_threshold: 5000,
        next_tier_name: 'gold',
      }),
    ),
    http.get(apiPath('/loyalty/rewards'), () => HttpResponse.json({ data: [REWARD] })),
    http.post(apiPath('/loyalty/redeem'), async ({ request }) => {
      keys.push(request.headers.get('Idempotency-Key'));
      await delay(50);
      return (
        redeem?.() ?? HttpResponse.json({ success: true, message: 'ok', remaining_points: 750 })
      );
    }),
  );
  return keys;
}

beforeEach(() => {
  setAccessToken('token');
  toast.mockClear();
  capabilities.enabled = true;
});

describe('loyalty dashboard', () => {
  it('shows a customer without a profile as a member with zero points', async () => {
    server.use(
      http.get(apiPath('/loyalty/profile'), () =>
        HttpResponse.json(
          { error: { code: 'NOT_FOUND', message: 'loyalty profile not found' } },
          { status: 404 },
        ),
      ),
      http.get(apiPath('/loyalty/transactions'), () =>
        HttpResponse.json({ data: null, meta: { page: 1, limit: 10, total: 0, total_pages: 1 } }),
      ),
    );
    renderDashboard();

    expect(await screen.findByRole('heading', { name: 'Bronze' })).toBeInTheDocument();
    expect(await screen.findByText('Belum ada aktivitas poin.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('offers a retry when the profile cannot be loaded', async () => {
    server.use(http.get(apiPath('/loyalty/profile'), () => HttpResponse.json({}, { status: 500 })));
    const user = renderDashboard();

    const alert = await screen.findByRole('alert');
    serve();
    await user.click(within(alert).getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByRole('heading', { name: 'Silver' })).toBeInTheDocument();
  });

  it('hides rewards until the API lists them', async () => {
    capabilities.enabled = false;
    serve();
    renderDashboard();

    expect(await screen.findByRole('heading', { name: 'Riwayat Poin' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Katalog Hadiah' })).not.toBeInTheDocument();
  });
});

describe('redeeming a reward', () => {
  it('sends one request with a key, however fast the button is clicked', async () => {
    const keys = serve();
    const user = renderDashboard();

    await user.dblClick(await screen.findByRole('button', { name: 'Tukar' }));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Hadiah berhasil diklaim', variant: 'success' }),
      ),
    );
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('repeats the key after a lost response and takes a new one after an answer', async () => {
    let attempt = 0;
    const keys = serve({
      redeem: () => {
        attempt += 1;
        if (attempt === 1) return HttpResponse.error();
        if (attempt === 2)
          return HttpResponse.json({ error: { code: 'X', message: 'no' } }, { status: 400 });
        return HttpResponse.json({ success: true, message: 'ok', remaining_points: 750 });
      },
    });
    const user = renderDashboard();

    for (let click = 1; click <= 3; click += 1) {
      const button = await screen.findByRole('button', { name: 'Tukar' });
      await waitFor(() => expect(button).toBeEnabled());
      await user.click(button);
      await waitFor(() => expect(toast).toHaveBeenCalledTimes(click));
    }

    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('says how many points are missing', async () => {
    serve({ points: 250 });
    renderDashboard();

    expect(await screen.findByRole('button', { name: 'Kurang 250 poin' })).toBeDisabled();
  });
});
