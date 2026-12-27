import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { scrubData, scrubText } from '@/shared/telemetry/scrub';

const posthog = vi.hoisted(() => ({
  init: vi.fn(),
  capture: vi.fn(),
  opt_out_capturing: vi.fn(),
  opt_in_capturing: vi.fn(),
  has_opted_out_capturing: vi.fn(() => false),
  reset: vi.fn(),
  set_config: vi.fn(),
}));
const sentryOptions = vi.hoisted(() => ({ enabled: true }));
const sentry = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  getClient: () => ({ getOptions: () => sentryOptions }),
  getIsolationScope: () => ({ clear: vi.fn() }),
  getCurrentScope: () => ({ clear: vi.fn() }),
}));
vi.mock('posthog-js', () => ({ default: posthog }));
vi.mock('@sentry/browser', () => sentry);

async function load() {
  const [ph, se] = await Promise.all([
    import('@/shared/telemetry/posthog'),
    import('@/shared/telemetry/sentry'),
  ]);
  return { ...ph, ...se };
}

describe('telemetry SDKs', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'ph-key');
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://key@o1.ingest.sentry.io/1');
    localStorage.clear();
  });

  afterEach(() => vi.unstubAllEnvs());

  // Modules are reset per test, so the consent store must be the instance they import.
  async function setup() {
    const consent = await import('@/shared/consent/store');
    return { consent, telemetry: await load() };
  }

  it('never load without consent, and forget what happened before it', async () => {
    const { consent, telemetry } = await setup();
    consent.setAccountConsent(null);
    telemetry.capturePosthogEvent('before');
    telemetry.captureSentryException(new Error('before'));
    await vi.dynamicImportSettled();
    expect(posthog.init).not.toHaveBeenCalled();
    expect(sentry.init).not.toHaveBeenCalled();

    consent.saveConsentChoices({ analytics: true, personalization: false });
    telemetry.capturePosthogEvent('after');
    await vi.waitFor(() => expect(posthog.capture).toHaveBeenCalledWith('after', undefined));
    expect(posthog.capture).toHaveBeenCalledTimes(1);
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it('hold calls back while the account answer is pending, and drop them when it refuses', async () => {
    const { consent, telemetry } = await setup();
    consent.saveConsentChoices({ analytics: true, personalization: false });
    consent.setAccountConsent(undefined);
    telemetry.capturePosthogEvent('held');
    await vi.dynamicImportSettled();
    expect(posthog.init).not.toHaveBeenCalled();

    consent.setAccountConsent({ analytics: false, personalization: true });
    consent.setAccountConsent({ analytics: true, personalization: true });
    telemetry.capturePosthogEvent('sent');
    await vi.waitFor(() => expect(posthog.capture).toHaveBeenCalled());
    expect(posthog.capture.mock.calls).toEqual([['sent', undefined]]);
  });

  it('stop when consent is withdrawn, and resume when it is given again', async () => {
    const { consent, telemetry } = await setup();
    consent.setAccountConsent(null);
    consent.saveConsentChoices({ analytics: true, personalization: false });
    telemetry.captureSentryException(new Error('first'));
    telemetry.capturePosthogEvent('first');
    await vi.waitFor(() => {
      expect(sentry.captureException).toHaveBeenCalledTimes(1);
      expect(posthog.capture).toHaveBeenCalledTimes(1);
    });

    consent.saveConsentChoices({ analytics: false, personalization: false });
    expect(posthog.opt_out_capturing).toHaveBeenCalled();
    expect(posthog.set_config).toHaveBeenCalledWith({ disable_persistence: true });
    expect(sentryOptions.enabled).toBe(false);
    telemetry.captureSentryException(new Error('second'));
    telemetry.capturePosthogEvent('second');

    consent.saveConsentChoices({ analytics: true, personalization: false });
    telemetry.capturePosthogEvent('third');
    expect(posthog.capture.mock.calls.map(([name]) => name)).toEqual(['first', 'third']);
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
    expect(posthog.init).toHaveBeenCalledTimes(1);
  });

  it('never load without a key', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', '');
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '');
    const { consent, telemetry } = await setup();
    consent.setAccountConsent(null);
    consent.saveConsentChoices({ analytics: true, personalization: true });
    telemetry.capturePosthogEvent('x');
    telemetry.captureSentryException(new Error('x'));
    await vi.dynamicImportSettled();
    expect(posthog.init).not.toHaveBeenCalled();
    expect(sentry.init).not.toHaveBeenCalled();
  });

  it('strips personal data from error reports', async () => {
    const { consent, telemetry } = await setup();
    consent.setAccountConsent(null);
    consent.saveConsentChoices({ analytics: true, personalization: false });
    telemetry.captureSentryException(new Error('x'));
    await vi.waitFor(() => expect(sentry.init).toHaveBeenCalled());
    const { beforeSend, beforeBreadcrumb } = sentry.init.mock.calls[0][0];

    const event = beforeSend({
      user: { email: 'jane@shop.id' },
      request: {
        url: 'https://shop.id/reset-password?token=abc',
        headers: { Cookie: 'a=b' },
        cookies: { a: 'b' },
      },
      extra: { orderId: 'o1', address: 'Jl. Mawar 1' },
      exception: {
        values: [
          {
            type: 'Error',
            value: 'No account for jane@shop.id',
            stacktrace: { frames: [{ filename: 'https://shop.id/verify-email?token=abc' }] },
          },
        ],
      },
      breadcrumbs: [{ category: 'fetch', data: { url: '/api/geocode/search?q=Jl.+Mawar' } }],
    });
    expect(JSON.stringify(event)).not.toMatch(/jane|abc|Mawar|Cookie/);
    expect(event).toMatchObject({ extra: { orderId: 'o1' } });
    expect(beforeBreadcrumb({ category: 'console', message: 'anything' })).toBeNull();
  });
});

describe('scrubbing', () => {
  it.each([
    ['https://shop.id/verify-email?token=abc#x', 'https://shop.id/verify-email'],
    ['GET /users/me/addresses?q=mawar failed', 'GET /users/me/addresses failed'],
    ['sent to jane.doe+x@shop.co.id today', 'sent to [email] today'],
    ['Bearer abc.def', 'Bearer [token]'],
    ['call 081234567890 or +6281234567890', 'call [phone] or [phone]'],
    ['3 items, order 7f3a', '3 items, order 7f3a'],
  ])('%s', (input, expected) => expect(scrubText(input)).toBe(expected));

  it('drops private keys at any depth and keeps the rest', () => {
    expect(
      scrubData({
        productId: 'p1',
        trackingNumber: 'JNE1',
        filters: { query: 'kado untuk ibu', sort: 'new' },
        items: [{ phone: '1', rating: 5 }],
      }),
    ).toEqual({ productId: 'p1', filters: { sort: 'new' }, items: [{ rating: 5 }] });
  });
});
