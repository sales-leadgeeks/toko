import { expect, test } from '@playwright/test';

import {
  navigateToCheckout,
  openAddressDialog,
  openCheckout,
  seedCartFromHome,
  selectAddress,
  selectShipping,
  waitForAddressAnnouncement,
} from './fixtures';

test.describe('Checkout address flow', () => {
  test.describe('Address selection', () => {
    test('user can select from saved addresses', async ({ page }) => {
      await seedCartFromHome(page);
      await navigateToCheckout(page);

      // Select a different saved address so the live-region announcement changes.
      await selectAddress(page, 1);
      await waitForAddressAnnouncement(page);

      // Verify selection is reflected
      const selectedRadio = page.locator('[data-address-item][role="radio"]').nth(1);
      await expect(selectedRadio).toHaveAttribute('aria-checked', 'true');
    });

    test('user can switch between addresses', async ({ page }) => {
      await seedCartFromHome(page);
      await navigateToCheckout(page);

      // Select first address
      await selectAddress(page, 0);
      const firstRadio = page.locator('[data-address-item][role="radio"]').first();
      await expect(firstRadio).toHaveAttribute('aria-checked', 'true');

      await selectAddress(page, 1);
      const secondRadio = page.locator('[data-address-item][role="radio"]').nth(1);
      await expect(secondRadio).toHaveAttribute('aria-checked', 'true');
      await expect(firstRadio).toHaveAttribute('aria-checked', 'false');
    });

    test('selected address triggers shipping options update', async ({ page }) => {
      await seedCartFromHome(page);
      await navigateToCheckout(page);

      // Select address
      await selectAddress(page);

      // Wait for shipping options to appear
      const shippingSection = page.getByRole('heading', { name: 'Opsi Pengiriman' });
      await expect(shippingSection).toBeVisible({ timeout: 10_000 });

      // Verify at least one shipping option is available
      const shippingRadios = page.locator('input[name="shipping-option"]');
      await expect(shippingRadios.first()).toBeVisible();
    });
  });

  test.describe('Address manager dialog', () => {
    test('user can open address manager dialog', async ({ page }) => {
      await seedCartFromHome(page);
      await navigateToCheckout(page);

      await openAddressDialog(page);

      // Verify dialog is open
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
    });

    test('address manager shows saved addresses', async ({ page }) => {
      await seedCartFromHome(page);
      await navigateToCheckout(page);

      await openAddressDialog(page);
      await expect(
        page
          .getByRole('dialog')
          .getByRole('button', { name: /Edit|Ubah/ })
          .first(),
      ).toBeVisible();
    });

    test('user can close address manager dialog', async ({ page }) => {
      await seedCartFromHome(page);
      await navigateToCheckout(page);

      await openAddressDialog(page);

      // Close dialog
      const closeButton = page
        .getByRole('dialog')
        .getByRole('button', { name: /close|tutup|×/i })
        .first();
      if (await closeButton.isVisible()) {
        await closeButton.click();
      } else {
        // Press escape as fallback
        await page.keyboard.press('Escape');
      }

      // Verify dialog is closed
      await expect(page.getByRole('dialog')).not.toBeVisible();
    });
  });

  test.describe('Address validation', () => {
    test('checkout button is disabled without address selection', async ({ page }) => {
      // Mock empty addresses scenario
      await page.route('**/api/v1/users/me/addresses*', async (route) => {
        if (route.request().method() === 'GET') {
          await route.fulfill({
            status: 200,
            body: JSON.stringify({ data: [] }),
            headers: { 'content-type': 'application/json' },
          });
        } else {
          await route.continue();
        }
      });

      await openCheckout(page);

      await expect(page.getByText('Belum ada alamat terpilih', { exact: false })).toBeVisible();
      await expect(page.getByRole('button', { name: /Bayar sekarang/i })).toBeDisabled();
    });

    test('address selection enables proceed button', async ({ page }) => {
      await seedCartFromHome(page);
      await navigateToCheckout(page);

      // Select address
      await selectAddress(page);

      // Select shipping
      await selectShipping(page);

      // Proceed button should be enabled
      const proceedButton = page.getByRole('button', { name: /Bayar sekarang/i });
      await expect(proceedButton).toBeEnabled({ timeout: 15_000 });
    });
  });

  test.describe('Address accessibility', () => {
    test('address selection is announced to screen readers', async ({ page }) => {
      await seedCartFromHome(page);
      await navigateToCheckout(page);

      // Select address
      await selectAddress(page);

      // Check for sr-only announcement
      const announcement = page.locator('p.sr-only').filter({ hasText: /Alamat/ });
      await expect(announcement.first()).toBeVisible();
      await expect(announcement.first()).toContainText(/dipilih/i);
    });

    test('address radio buttons have proper labels', async ({ page }) => {
      await seedCartFromHome(page);
      await navigateToCheckout(page);

      const radios = page.locator('[data-address-item][role="radio"]');
      await expect(radios.first()).toBeVisible();
      for (const radio of await radios.all()) {
        await expect(radio).toHaveAccessibleName(/Jl\.|\d{5}/);
      }
    });
  });

  test.describe('Address with shipping integration', () => {
    test('changing address refreshes shipping options', async ({ page }) => {
      await seedCartFromHome(page);
      await navigateToCheckout(page);

      await selectAddress(page, 0);
      await expect(page.locator('input[name="shipping-option"]').first()).toBeAttached();

      const quote = page.waitForRequest('**/quote/shipping');
      await selectAddress(page, 1);
      await quote;
      await expect(page.locator('input[name="shipping-option"]').first()).toBeAttached();
    });

    test('selecting shipping after address completes checkout requirements', async ({ page }) => {
      await seedCartFromHome(page);
      await navigateToCheckout(page);

      // Complete address selection
      await selectAddress(page);

      // Complete shipping selection
      const shippingLabel = await selectShipping(page);

      // Verify shipping is selected
      expect(shippingLabel.length).toBeGreaterThan(0);

      // Proceed button should now be enabled
      const proceedButton = page.getByRole('button', { name: /Bayar sekarang/i });
      await expect(proceedButton).toBeEnabled({ timeout: 15_000 });
    });
  });
});
