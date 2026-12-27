import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { MOCK_ADMIN_TOKEN } from '../../src/mocks/fixtures';

/**
 * WCAG 2.2 A and AA rules on the key pages, in both themes, plus the keyboard
 * paths a rule engine cannot see.
 */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const STOREFRONT = [
  '/',
  '/products',
  '/products/macbook-pro-14-m3',
  '/cart',
  '/checkout',
  '/login',
  '/register',
  '/account',
  '/account/orders',
  '/account/privacy',
  '/account/loyalty',
  '/favorites',
  '/vouchers',
  '/flash-sales',
  '/compare',
];
const ADMIN = [
  '/admin',
  '/admin/products',
  '/admin/products/new',
  '/admin/orders',
  '/admin/vouchers',
  '/admin/flash-sales/new',
  '/admin/reports',
  '/admin/staff',
  '/admin/settings',
];

async function prepare(page: Page, theme: 'light' | 'dark', token: string | null) {
  await page.addInitScript(
    ([themeName, accessToken]) => {
      localStorage.setItem('theme', themeName!);
      if (accessToken) localStorage.setItem('accessToken', accessToken);
    },
    [theme, token] as const,
  );
}

/** The rules broken on the settled page, which has to be the one that was asked for. */
async function violations(page: Page, path: string) {
  // Colours are measured on the settled page, not halfway through an entrance animation.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('h1').first()).toBeVisible();
  await expect(page.locator('[aria-busy="true"], .animate-pulse, .animate-spin')).toHaveCount(0);
  // A guard that sends everybody away would otherwise have the login page checked every time.
  expect(new URL(page.url()).pathname).toBe(path);
  const { violations: found } = await new AxeBuilder({ page })
    .withTags(TAGS)
    // Third-party markup and developer overlays.
    .exclude('.leaflet-container')
    .exclude('nextjs-portal')
    .exclude('.tsqd-parent-container')
    .analyze();
  return found.map(({ id, nodes }) => ({
    id,
    nodes: nodes.map(({ target, failureSummary }) => `${target.join(' ')}: ${failureSummary}`),
  }));
}

/** Dark mode shares the markup, so a sample of pages is enough to check its colours. */
const DARK_SAMPLE = new Set([
  '/',
  '/products/macbook-pro-14-m3',
  '/checkout',
  '/account',
  '/admin',
]);

for (const theme of ['light', 'dark'] as const) {
  const isChecked = (path: string) => theme === 'light' || DARK_SAMPLE.has(path);

  test.describe(`accessibility rules (${theme})`, () => {
    for (const path of STOREFRONT.filter(isChecked)) {
      test(`storefront ${path}`, async ({ page }) => {
        const isGuestPage = path === '/login' || path === '/register';
        await prepare(page, theme, isGuestPage ? null : 'mock-access-token-12345');
        await page.goto(path);
        expect(await violations(page, path)).toEqual([]);
      });
    }

    for (const path of ADMIN.filter(isChecked)) {
      test(`admin ${path}`, async ({ page }) => {
        await prepare(page, theme, MOCK_ADMIN_TOKEN);
        await page.goto(path);
        const found = await violations(page, path);
        // Refused pages keep their address, so the staff shell and no refusal must be there.
        await expect(page.getByTestId('admin-role').first()).toBeVisible();
        await expect(page.getByTestId('admin-forbidden')).toHaveCount(0);
        expect(found).toEqual([]);
      });
    }
  });
}

test.describe('keyboard', () => {
  test('the skip link jumps over the navigation', async ({ page }) => {
    await page.goto('/products');
    await expect(page.getByTestId('product-card').first()).toBeVisible();
    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: 'Lewati ke konten utama' });
    await expect(skipLink).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main-content')).toBeFocused();
  });

  test('a dialog keeps the focus inside and gives it back', async ({ page }) => {
    await prepare(page, 'light', 'mock-access-token-12345');
    await page.goto('/cart');
    const trigger = page.getByRole('button', { name: /^Buka keranjang/ });
    const drawer = page.getByRole('dialog', { name: 'Keranjang Anda' });
    // The button is in the server's HTML; the key does nothing until React attaches.
    await expect(async () => {
      if (!(await drawer.isVisible())) {
        await trigger.focus();
        await page.keyboard.press('Enter');
      }
      await expect(drawer).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    for (let step = 0; step < 8; step += 1) {
      await page.keyboard.press('Tab');
      expect(await drawer.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('every focused control on the product page shows its focus', async ({ page }) => {
    await page.goto('/products/macbook-pro-14-m3');
    await expect(page.locator('#main-content').getByTestId('add-to-cart')).toHaveCount(1);
    const reject = page.getByRole('button', { name: 'Tolak Semua' });
    if (await reject.isVisible().catch(() => false)) await reject.click();
    for (let step = 0; step < 25; step += 1) {
      await page.keyboard.press('Tab');
      const unmarked = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement | null;
        if (!element || element === document.body || element.closest('nextjs-portal')) return null;
        const marked = (node: Element | null) => {
          if (!node) return false;
          const { outlineStyle, outlineWidth, boxShadow } = getComputedStyle(node);
          return (outlineStyle !== 'none' && outlineWidth !== '0px') || boxShadow !== 'none';
        };
        return marked(element) || marked(element.parentElement)
          ? null
          : element.outerHTML.slice(0, 200);
      });
      expect(unmarked).toBeNull();
    }
  });
});
