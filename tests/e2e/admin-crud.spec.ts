import { expect, test, type Page } from '@playwright/test';

import { installIsolatedAdminSession } from './fixtures/admin-session';

/**
 * The admin sections besides products and orders, against the mock API (per-session store in
 * src/mocks/resolvers/admin-ops.ts). Every change is read back after a reload. Rows and fields are
 * found by `data-testid` or label `for` ids; buttons by their Indonesian names.
 */

const dialog = (page: Page) => page.getByRole('dialog');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).first();

test.describe('admin CRUD', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    await installIsolatedAdminSession(page, testInfo);
  });

  for (const { path, add } of [
    { path: '/admin/categories', add: 'Tambah Kategori' },
    { path: '/admin/brands', add: 'Tambah Merek' },
  ]) {
    test(`${path}: create, rename and delete`, async ({ page }) => {
      await page.goto(path);
      const cards = page.getByTestId('admin-taxonomy-card');
      await expect(cards.first()).toBeVisible();
      const seeded = await cards.count();

      await button(page, add).click();
      await page.locator('#taxonomy-name').fill('Zebra Uji');
      await expect(page.locator('#taxonomy-slug')).toHaveValue('zebra-uji');
      await dialog(page).getByRole('button', { name: 'Buat' }).click();
      await expect(cards).toHaveCount(seeded + 1);

      // A taken name is explained in the dialog, which stays open.
      await button(page, add).click();
      await page.locator('#taxonomy-name').fill('Zebra Uji');
      await dialog(page).getByRole('button', { name: 'Buat' }).click();
      await expect(dialog(page).getByRole('alert')).toContainText('sudah dipakai');
      await page.keyboard.press('Escape');
      await button(page, 'Buang perubahan').click();

      await button(page, 'Ubah Zebra Uji').click();
      await page.locator('#taxonomy-name').fill('Zebra Baru');
      await dialog(page).getByRole('button', { name: 'Perbarui' }).click();
      await expect(button(page, 'Ubah Zebra Baru')).toBeVisible();
      await page.reload();
      await button(page, 'Hapus Zebra Baru').click();
      await dialog(page).getByRole('button', { name: 'Hapus' }).click();
      await expect(cards).toHaveCount(seeded);
    });
  }

  test('vouchers: validate, create, edit without losing the scope, end and delete', async ({
    page,
  }) => {
    await page.goto('/admin/vouchers');
    const rows = page.getByTestId('admin-voucher-row');
    await expect(rows).toHaveCount(3);

    await button(page, 'Buat Voucher').click();
    await dialog(page).getByRole('button', { name: 'Buat', exact: true }).click();
    await expect(page.locator('#voucher-code')).toBeFocused();
    await expect(page.locator('#voucher-code-error')).toBeVisible();
    await page.locator('#voucher-code').fill('uji-1');
    await page.locator('#voucher-amount').fill('0,01');
    await dialog(page).getByRole('button', { name: 'Buat', exact: true }).click();
    const created = rows.filter({ hasText: 'UJI-1' });
    await expect(created).toContainText('0,01%');

    // SAVE50K is limited to one category; editing the amount must keep that.
    await button(page, 'Ubah SAVE50K').click();
    await page.locator('#voucher-amount').fill('60000');
    await dialog(page).getByRole('button', { name: 'Perbarui' }).click();
    await page.reload();
    const scoped = rows.filter({ hasText: 'SAVE50K' });
    await expect(scoped).toContainText('60.000');
    await expect(scoped).toContainText('Hanya untuk produk tertentu');

    await button(page, 'Akhiri UJI-1 sekarang').click();
    await dialog(page).getByRole('button', { name: 'Akhiri sekarang' }).click();
    await expect(created.locator('[data-status="ended"]')).toBeVisible();
    await button(page, 'Hapus UJI-1').click();
    await dialog(page).getByRole('button', { name: 'Hapus' }).click();
    await expect(created).toHaveCount(0);
  });

  test('flash sales: create from the product search, edit and end', async ({ page }) => {
    await page.goto('/admin/flash-sales/new');
    await page.locator('#fs-name').fill('Uji Kilat');
    await page.locator('#fs-starts-at').fill('2035-01-31T23:00');
    await page.locator('#fs-ends-at').fill('2035-01-31T22:00');
    await button(page, 'Tambah Produk').click();
    await dialog(page)
      .getByRole('button', { name: /^Tambah / })
      .first()
      .click();
    await dialog(page).getByRole('button', { name: 'Selesai' }).click();
    await page.locator('#fs-item-sale-price-0').fill('1');
    await button(page, 'Buat Flash Sale').click();
    await expect(page.locator('#fs-ends-at-error')).toBeVisible();
    // Past midnight at the end of the month.
    await page.locator('#fs-ends-at').fill('2035-02-01T01:00');
    await button(page, 'Buat Flash Sale').click();
    await expect(page).toHaveURL(/\/admin\/flash-sales\/[^/]+\/edit$/);

    await page.reload();
    await expect(page.locator('#fs-starts-at')).toHaveValue('2035-01-31T23:00');
    await expect(page.locator('#fs-ends-at')).toHaveValue('2035-02-01T01:00');
    await page.locator('#fs-item-stock-limit-0').fill('5');
    await button(page, 'Simpan Perubahan').click();
    await expect(page.getByText('Flash sale diperbarui').first()).toBeVisible();

    await button(page, 'Terjadwal').click();
    await expect(page.getByTestId('flash-sale-state')).toHaveAttribute('data-state', 'upcoming');
    await page.goto('/admin/flash-sales');
    await expect(
      page.getByTestId('admin-flash-sale-row').filter({ hasText: 'Uji Kilat' }),
    ).toContainText('Akan datang');
  });

  test('inventory: find a variant and set its stock', async ({ page }) => {
    await page.goto('/admin/inventory');
    const rows = page.getByTestId('inventory-row');
    const sku = (await rows.first().locator('p').first().textContent())!.trim();
    await page.getByRole('searchbox').fill(sku);
    await expect(rows).toHaveCount(1);
    await rows.getByRole('textbox').fill('0');
    await rows.getByRole('button', { name: 'Simpan' }).click();
    await expect(rows).toHaveAttribute('data-stock-status', 'out');
    // The search is part of the URL, so the reload shows the same row.
    await expect(page).toHaveURL(/[?&]q=/);
    await page.reload();
    await expect(rows).toHaveAttribute('data-stock-status', 'out');
  });

  test('returns: approve, then refund part of the money', async ({ page }) => {
    await page.goto('/admin/returns');
    const row = page.getByTestId('admin-return-row');
    await row.getByTestId('admin-return-status-APPROVED').click();
    await expect(row.getByTestId('admin-return-status')).toHaveAttribute('data-status', 'APPROVED');
    await row.getByTestId('admin-return-refund').click();
    await page.locator('#refund-amount').fill('999999999999');
    await page.getByTestId('admin-return-refund-submit').click();
    await expect(dialog(page).getByRole('alert')).toContainText('melebihi');
    await page.locator('#refund-amount').fill('10000');
    await page.getByTestId('admin-return-refund-submit').click();
    await expect(row.getByTestId('admin-return-status')).toHaveAttribute('data-status', 'REFUNDED');
    await page.reload();
    await expect(row.getByTestId('admin-return-refund-state')).toContainText('10.000');
  });

  test('support: reply and close a ticket', async ({ page }) => {
    await page.goto('/admin/support');
    const ticket = page.getByTestId('admin-ticket');
    await ticket.getByRole('textbox').fill('Sedang kami cek.');
    await ticket.getByRole('button', { name: 'Kirim balasan' }).click();
    const status = ticket.getByTestId('admin-ticket-status');
    await expect(status).toHaveAttribute('data-status', 'PENDING_CUSTOMER');
    await ticket.getByRole('combobox').selectOption('CLOSED');
    await expect(status).toHaveAttribute('data-status', 'CLOSED');
    await page.reload();
    await expect(ticket.getByText('Sedang kami cek.')).toBeVisible();
    await expect(status).toHaveAttribute('data-status', 'CLOSED');
  });

  test('orders: cancelling a paid order leads to the refund list', async ({ page }) => {
    await page.goto('/admin/orders?status=PAID');
    const row = page.getByTestId('admin-order-row').first();
    const number = (await row.getByRole('button').first().textContent())!;
    await row.getByTestId('admin-order-status-select').click();
    await page.getByTestId('admin-order-status-option-CANCELLED').click();
    await page.getByTestId('order-status-confirm').click();
    const notice = page.getByTestId('refund-needed-notice');
    await expect(notice).toContainText(number);
    await notice.getByRole('link').click();
    await expect(page.getByTestId('admin-refund-row').filter({ hasText: number })).toBeVisible();
  });

  test('a dialog gives the focus back to the button that opened it', async ({ page }) => {
    await page.goto('/admin/vouchers');
    const edit = button(page, 'Ubah WELCOME10');
    await edit.focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(edit).toBeFocused();
  });
});
