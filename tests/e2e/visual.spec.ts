import { expect, test, type Page } from '@playwright/test';

import { MOCK_ADMIN_TOKEN } from '../../src/mocks/fixtures';

import { installSeededSession } from './fixtures/auth.fixture';

/** Pages whose mock data does not change from run to run. */
const GUEST = {
  home: '/',
  products: '/products',
  'no-results': '/products?q=tidak-ada-produk-ini',
  product: '/products/macbook-pro-14-m3',
  login: '/login',
  register: '/register',
  faq: '/faq',
  compare: '/compare',
};
const CUSTOMER = { cart: '/cart', checkout: '/checkout', account: '/account/profile' };
const ADMIN = {
  'admin-products': '/admin/products',
  'admin-product-form': '/admin/products/new',
  'admin-voucher-form': '/admin/vouchers',
};
const DARK = ['home', 'product', 'cart', 'admin-products'];

async function shoot(page: Page, name: string, path: string, theme: 'light' | 'dark') {
  await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
  // Photos come from another host. Without them every run shows the same placeholders.
  await page.route('**/_next/image**', (route) => route.abort());
  await page.goto(path);
  if (!path.startsWith('/admin')) {
    const reject = page.getByRole('button', { name: 'Tolak Semua' });
    await reject.click();
    await expect(reject).toBeHidden();
  } else {
    await expect(page.locator('h1')).toBeVisible();
  }
  await expect(page.locator('[aria-busy="true"], .animate-pulse, .animate-spin')).toHaveCount(0);
  await expect(page).toHaveScreenshot(`${name}-${theme}.png`, {
    fullPage: true,
    // Dates and running clocks.
    mask: [page.locator('time, [role="timer"], [data-dynamic]')],
  });
}

for (const theme of ['light', 'dark'] as const) {
  for (const [group, pages] of Object.entries({ GUEST, CUSTOMER, ADMIN })) {
    for (const [name, path] of Object.entries(pages)) {
      if (theme === 'dark' && !DARK.includes(name)) continue;
      test(`${name} (${theme})`, async ({ page }) => {
        if (group === 'CUSTOMER') await installSeededSession(page);
        if (group === 'ADMIN') {
          await page.addInitScript(
            (token) => localStorage.setItem('accessToken', token),
            MOCK_ADMIN_TOKEN,
          );
        }
        await shoot(page, name, path, theme);
      });
    }
  }
}
