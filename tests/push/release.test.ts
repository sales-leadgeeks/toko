import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { webPushApi } from '@/entities/web-push/api';
import { releasePushSubscription } from '@/entities/web-push/release';

vi.mock('@/entities/web-push/api', () => ({
  webPushApi: { unsubscribe: vi.fn(async () => undefined) },
}));

const ENDPOINT = 'https://push.example.com/abc';
const unsubscribeBrowser = vi.fn(async () => true);

function stubBrowser(subscription: object | null) {
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      getRegistration: async () => ({
        pushManager: { getSubscription: async () => subscription },
      }),
    },
  });
}

describe('releasePushSubscription', () => {
  beforeEach(() => stubBrowser({ endpoint: ENDPOINT, unsubscribe: unsubscribeBrowser }));

  afterEach(() => {
    vi.clearAllMocks();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('ends the subscription of this browser, here and at the API', async () => {
    await releasePushSubscription();
    expect(webPushApi.unsubscribe).toHaveBeenCalledExactlyOnceWith(ENDPOINT);
    expect(unsubscribeBrowser).toHaveBeenCalledOnce();
  });

  it('needs no session when only this browser is released', async () => {
    await releasePushSubscription({ localOnly: true });
    expect(webPushApi.unsubscribe).not.toHaveBeenCalled();
    expect(unsubscribeBrowser).toHaveBeenCalledOnce();
  });

  it('removes the subscriptions of all devices, also when this browser has none', async () => {
    stubBrowser(null);
    await releasePushSubscription({ everyDevice: true });
    expect(webPushApi.unsubscribe).toHaveBeenCalledExactlyOnceWith();
  });

  it('never fails a sign-out', async () => {
    vi.mocked(webPushApi.unsubscribe).mockRejectedValueOnce(new Error('offline'));
    unsubscribeBrowser.mockRejectedValueOnce(new Error('blocked'));
    await expect(releasePushSubscription({ everyDevice: true })).resolves.toBeUndefined();
  });
});
