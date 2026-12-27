import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '../utils/renderWithIntl';

import { PushNotificationBanner } from '@/entities/web-push/ui/PushNotificationBanner';
import { ProductAlertsCard, PushPreferencesCard } from '@/entities/web-push/ui/PushPreferencesCard';
import { server } from '@/mocks/server';
import { apiPath } from '@/mocks/utils';

const { toast, auth } = vi.hoisted(() => ({
  toast: vi.fn(),
  auth: { isAuthenticated: true },
}));
vi.mock('@/shared/ui/toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/components/providers/AuthProvider', () => ({ useOptionalAuth: () => auth }));

/** A browser with push support; `current` is its subscription. */
function stubBrowser({
  permission = 'default' as NotificationPermission,
  answer = 'granted',
} = {}) {
  const state: { current: { endpoint: string } | null } = { current: null };
  const subscription = {
    endpoint: 'https://push.example.com/abc',
    toJSON: () => ({
      endpoint: 'https://push.example.com/abc',
      keys: { p256dh: 'a-b_c', auth: 'd-e_f' },
    }),
    unsubscribe: vi.fn(async () => {
      state.current = null;
      return true;
    }),
  };
  const registration = {
    active: {},
    pushManager: {
      getSubscription: async () => state.current,
      subscribe: async () => {
        state.current = subscription;
        return subscription;
      },
    },
  };
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', { permission, requestPermission: async () => answer });
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: async () => registration },
  });
  return state;
}

function renderUi(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderWithIntl(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
  return userEvent.setup();
}

function serve({ subscribeStatus = 200 } = {}) {
  const bodies: Record<string, unknown[]> = { subscribe: [], preferences: [] };
  const preferences = {
    // The API reports `enabled` for customers who never subscribed.
    enabled: true,
    types: { order_update: true, promo_updates: true, stock_updates: true },
  };
  server.use(
    http.get(apiPath('/push/vapid-key'), () =>
      HttpResponse.json({ public_key: 'key', publicKey: 'key' }),
    ),
    http.get(apiPath('/push/preferences'), () => HttpResponse.json(preferences)),
    http.patch(apiPath('/push/preferences'), async ({ request }) => {
      const body = (await request.json()) as typeof preferences;
      bodies.preferences.push(body);
      return HttpResponse.json({ success: true, message: 'ok', ...body });
    }),
    http.post(apiPath('/push/subscription'), async ({ request }) => {
      bodies.subscribe.push(await request.json());
      return subscribeStatus === 200
        ? HttpResponse.json({ success: true, message: 'ok' })
        : HttpResponse.json({ error: { code: 'X', message: 'refused' } }, { status: 400 });
    }),
  );
  return bodies;
}

beforeEach(() => {
  toast.mockClear();
  auth.isAuthenticated = true;
  localStorage.removeItem('push-banner-dismissed');
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('push banner', () => {
  it('subscribes with the endpoint and keys at the top level', async () => {
    stubBrowser();
    const bodies = serve();
    const user = renderUi(<PushNotificationBanner />);

    await user.click(await screen.findByRole('button', { name: 'Aktifkan' }));

    await waitFor(() =>
      expect(bodies.subscribe).toEqual([
        { endpoint: 'https://push.example.com/abc', keys: { p256dh: 'a+b/c', auth: 'd+e/f' } },
      ]),
    );
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Aktifkan' })).not.toBeInTheDocument(),
    );
  });

  it('drops the browser subscription when the server refuses it', async () => {
    const browser = stubBrowser();
    serve({ subscribeStatus: 400 });
    const user = renderUi(<PushNotificationBanner />);

    await user.click(await screen.findByRole('button', { name: 'Aktifkan' }));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' })),
    );
    expect(browser.current).toBeNull();
    expect(screen.getByRole('button', { name: 'Aktifkan' })).toBeEnabled();
  });

  it('stays hidden for guests', async () => {
    auth.isAuthenticated = false;
    stubBrowser();
    serve();
    renderUi(<PushNotificationBanner />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('stays hidden once dismissed', async () => {
    stubBrowser();
    serve();
    const user = renderUi(<PushNotificationBanner />);
    await user.click(await screen.findByRole('button', { name: 'Tutup' }));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(localStorage.getItem('push-banner-dismissed')).toBe('true');
  });
});

describe('push settings', () => {
  it('is off for a browser that is not subscribed, whatever the server default says', async () => {
    stubBrowser();
    serve();
    renderUi(<PushPreferencesCard />);

    const toggle = await screen.findByRole('switch', { name: 'Aktifkan notifikasi push' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('switch', { name: 'Pembaruan pesanan' })).toBeDisabled();
  });

  it('sends every preference, because the API resets omitted ones', async () => {
    stubBrowser().current = { endpoint: 'https://push.example.com/abc' };
    const bodies = serve();
    const user = renderUi(<PushPreferencesCard />);

    await user.click(await screen.findByRole('switch', { name: 'Pembaruan pesanan' }));

    await waitFor(() =>
      expect(bodies.preferences).toEqual([
        {
          enabled: true,
          types: { order_update: false, promo_updates: true, stock_updates: true },
        },
      ]),
    );
  });

  it('lets a customer without push switch the product alerts', async () => {
    const bodies = serve();
    const user = renderUi(<ProductAlertsCard />);

    await user.click(await screen.findByRole('switch', { name: 'Stok dan harga produk' }));

    await waitFor(() =>
      expect(bodies.preferences).toEqual([
        {
          enabled: true,
          types: { order_update: true, promo_updates: true, stock_updates: false },
        },
      ]),
    );
  });

  it.each([
    ['the server has push disabled', () => stubBrowser(), 'Notifikasi push sedang tidak tersedia.'],
    [
      'notifications are blocked',
      () => {
        stubBrowser({ permission: 'denied' });
        serve();
      },
      /Notifikasi diblokir untuk situs ini/,
    ],
    ['the browser has no push', () => serve(), 'Browser ini tidak mendukung notifikasi push.'],
  ])('explains when %s', async (_case, arrange, text) => {
    server.use(
      http.get(apiPath('/push/vapid-key'), () =>
        HttpResponse.json(
          { error: { code: 'PUSH_DISABLED', message: 'not configured' } },
          { status: 503 },
        ),
      ),
    );
    arrange();
    renderUi(<PushPreferencesCard />);
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(
      screen.queryByRole('switch', { name: 'Aktifkan notifikasi push' }),
    ).not.toBeInTheDocument();
  });
});
