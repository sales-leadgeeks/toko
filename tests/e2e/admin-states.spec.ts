import { expect, test, type Page } from '@playwright/test';

import { installAdminSession } from './fixtures/auth.fixture';

/**
 * Every admin page shows the shared AdminLoading state while its data is
 * pending and AdminError with a working retry when the admin API fails.
 *
 * Selectors are `data-testid` only, so the spec survives the admin
 * translation. The new flash sale form loads nothing up front, and an unknown
 * id shows the not-found page, so neither is listed.
 */
const ADMIN_API = '**/api/v1/admin/**';

const RECOVERABLE_PAGES = [
  '/admin',
  '/admin/analytics',
  '/admin/audit-logs',
  '/admin/brands',
  '/admin/categories',
  '/admin/customers',
  '/admin/flash-sales',
  '/admin/inventory',
  '/admin/orders',
  '/admin/products',
  '/admin/products/new',
  '/admin/refunds',
  '/admin/reports',
  '/admin/returns',
  '/admin/settings',
  '/admin/staff',
  '/admin/support',
  '/admin/vouchers',
  '/admin/webhooks',
];

/**
 * Holds admin API calls until released, then aborts them while `failing` is
 * set. Returns controls plus a counter of intercepted requests.
 */
async function controlAdminApi(page: Page) {
  const state = { failing: true, requests: 0 };
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(ADMIN_API, async (route) => {
    state.requests += 1;
    await gate;
    if (state.failing) {
      await route.abort('failed');
    } else {
      await route.continue();
    }
  });
  return { state, release };
}

async function expectLoadingThenError(page: Page, path: string) {
  const api = await controlAdminApi(page);
  await page.goto(path);
  await expect(page.getByTestId('admin-loading').first()).toBeVisible();
  api.release();
  await expect(page.getByTestId('admin-error').first()).toBeVisible();
  return api;
}

test.describe('admin loading and error states', () => {
  test.beforeEach(async ({ page }) => {
    await installAdminSession(page);
  });

  for (const path of RECOVERABLE_PAGES) {
    test(`${path} shows loading, then error, and recovers on retry`, async ({ page }) => {
      const api = await expectLoadingThenError(page, path);
      api.state.failing = false;
      // Pages with several queries (e.g. the dashboard) can surface their
      // errors at different times, so keep retrying until none remain.
      await expect(async () => {
        for (const retry of await page.getByTestId('admin-error-retry').all()) {
          await retry.click({ timeout: 1_000 }).catch(() => {});
        }
        await expect(page.getByTestId('admin-error')).toHaveCount(0, { timeout: 2_000 });
      }).toPass({ timeout: 30_000 });
    });
  }
});
