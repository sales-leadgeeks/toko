import { expect, test, type Page } from '@playwright/test';

import { MOCK_ADMIN_TOKEN } from '@/mocks/fixtures';

// Production-only: runs from playwright.prod.config.ts (`pnpm e2e:prod`). Development relaxes the
// Content Security Policy (eval, websocket), so only a production build proves it (ADR-012).

const PUBLIC_PATHS = [
  '/',
  '/en',
  '/products',
  '/products?q=macbook',
  '/products/macbook-pro-14-m3',
  '/en/products/macbook-pro-14-m3',
  '/featured-products',
  '/flash-sales',
  '/vouchers',
  '/compare',
  '/cart',
  '/favorites',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password?token=x',
  '/verify-email',
  '/privacy',
  '/terms',
  '/shipping',
  '/health',
  '/offline',
  '/no-such-page',
  '/no-such.page',
];

const ACCOUNT_PATHS = [
  '/account',
  '/account/orders',
  '/account/orders/order-1',
  '/account/addresses',
  '/account/alerts',
  '/account/loyalty',
  '/account/notifications',
  '/account/privacy',
  '/account/profile',
  '/account/push-settings',
  '/account/support',
  '/returns',
  '/checkout',
  '/checkout/review?orderId=order-1',
  '/order/tracking/order-1',
  '/order/confirmation/order-1',
];

const ADMIN_PATHS = [
  '/admin',
  '/admin/analytics',
  '/admin/reports',
  '/admin/orders',
  '/admin/products',
  '/admin/products/new',
  '/admin/products/import',
  '/admin/categories',
  '/admin/flash-sales/new',
  '/admin/inventory',
  '/admin/staff',
  '/admin/settings',
  '/admin/webhooks',
  '/admin/audit-logs',
];

/** Every violation the browser reports, from the first byte of each document on. */
async function collectViolations(page: Page): Promise<string[]> {
  const violations: string[] = [];
  await page.exposeFunction('reportCspViolation', (text: string) => violations.push(text));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      const report = (window as unknown as { reportCspViolation: (text: string) => void })
        .reportCspViolation;
      report(
        `${location.pathname}: ${event.effectiveDirective} blocked ${event.blockedURI} ` +
          `(${event.sourceFile}:${event.lineNumber}) ${event.sample}`,
      );
    });
  });
  page.on('console', (message) => {
    if (/content security policy/i.test(message.text())) violations.push(message.text());
  });
  return violations;
}

async function walk(page: Page, paths: string[]) {
  for (const path of paths) {
    const response = await page.goto(path);
    const policy = response?.headers()['content-security-policy'] ?? '';
    expect(policy, `${path} is served with the policy`).toContain("object-src 'none'");
    await page.waitForLoadState('networkidle');
  }
}

test.describe('Content Security Policy', () => {
  test.use({ serviceWorkers: 'block' });

  test.beforeEach(async ({ context }) => {
    // Tiles and photos are not under test, only whether the policy lets them load.
    await context.route(/tile\.openstreetmap\.org|_next\/image/, (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>',
      }),
    );
  });

  test('public pages work under the policy', async ({ page }) => {
    const violations = await collectViolations(page);
    await walk(page, PUBLIC_PATHS);
    expect(violations).toEqual([]);
  });

  test('account and checkout pages work under the policy', async ({ page }) => {
    const violations = await collectViolations(page);
    await page.addInitScript(() => localStorage.setItem('accessToken', 'mock-token'));
    await walk(page, ACCOUNT_PATHS);
    expect(violations).toEqual([]);
  });

  test('admin pages work under the policy', async ({ page }) => {
    const violations = await collectViolations(page);
    await page.addInitScript(
      (token) => localStorage.setItem('accessToken', token),
      MOCK_ADMIN_TOKEN,
    );
    await walk(page, ADMIN_PATHS);
    expect(violations).toEqual([]);
  });

  test('the address map loads its tiles and marker', async ({ page }) => {
    const violations = await collectViolations(page);
    await page.addInitScript(() => localStorage.setItem('accessToken', 'mock-token'));
    await page.goto('/account/addresses');
    await page.getByRole('button', { name: 'Tolak Semua' }).click();
    await page
      .getByRole('button', { name: /Tambah/ })
      .first()
      .click();
    const tile = page.waitForResponse(/tile\.openstreetmap\.org/);
    await page.getByRole('button', { name: /peta/i }).first().click();
    expect((await tile).ok()).toBe(true);
    await expect(page.locator('.leaflet-container')).toBeVisible();
    expect(violations).toEqual([]);
  });

  // Proves that the collector above sees violations, and that injected markup cannot run.
  test('injected scripts are blocked', async ({ page }) => {
    const violations = await collectViolations(page);
    await page.goto('/privacy');
    await page.evaluate(() => {
      const inline = document.createElement('script');
      inline.textContent = 'window.injected = true';
      const remote = document.createElement('script');
      remote.src = 'https://evil.example/x.js';
      const holder = document.createElement('div');
      holder.innerHTML = '<img src="data:," onerror="window.injected = true">';
      document.body.append(inline, remote, holder);
    });

    // The browser reports each one on its own, in no fixed order.
    for (const blocked of [
      'https://evil.example/x.js',
      'script-src-elem blocked inline',
      'script-src-attr blocked inline',
    ]) {
      await expect.poll(() => violations.join('\n')).toContain(blocked);
    }
    expect(await page.evaluate(() => 'injected' in window)).toBe(false);
  });
});
