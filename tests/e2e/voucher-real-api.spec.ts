import type { Page } from '@playwright/test';

import { expect, registerWithRealApi, test } from './fixtures/real-api-auth.fixture';

/**
 * Cart vouchers against the real toko-api, with the codes that
 * scripts/ci/real-api-seed.sql creates. The API prices the cart; the page only
 * shows what it answers.
 */

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080/api/v1').replace(
  /\/$/,
  '',
);
const TENANT_ID = process.env.NEXT_PUBLIC_TENANT_ID?.trim();

test.use({ serviceWorkers: 'block' });

async function amountOf(page: Page, label: string): Promise<number> {
  const row = page.getByText(label, { exact: true }).locator('xpath=..');
  return Number(((await row.textContent()) ?? '').replace(label, '').replace(/\D/g, ''));
}

test('a customer applies, is refused and removes a voucher', async ({ page, request }) => {
  const response = await request.get(`${API_URL}/products?limit=50&inStock=true`, {
    headers: TENANT_ID ? { 'X-Tenant-ID': TENANT_ID } : undefined,
  });
  const { data } = (await response.json()) as { data: { slug: string; stock: number }[] };
  const product = data.find(({ stock }) => stock > 0)!;

  await registerWithRealApi(page, {
    name: 'E2E Voucher',
    email: `e2e.voucher.${Date.now().toString(36)}@example.com`,
    password: 'Password123!',
  });
  await page.goto(`/products/${product.slug}`);
  const accept = page.getByRole('button', { name: 'Terima Semua' });
  if (await accept.isVisible().catch(() => false)) await accept.click();
  await page.getByTestId('add-to-cart').click();
  await expect(page.getByRole('button', { name: /Buka keranjang berisi 1 barang/ })).toBeVisible();
  await page.goto('/cart');

  const field = page.getByLabel('Masukkan kode');
  const apply = async (code: string) => {
    await field.fill(code);
    await page.getByRole('button', { name: 'Terapkan' }).click();
  };
  const refusal = page.locator('main [role="alert"]');

  await apply('TIDAKADA');
  await expect(refusal).toHaveText('Kode promo tidak ditemukan. Periksa ejaannya.');
  await apply('E2EOLD');
  await expect(refusal).toHaveText('Kode promo ini sudah kedaluwarsa.');
  await apply('E2EMIN');
  await expect(refusal).toHaveText('Total belanja belum mencapai minimum untuk kode promo ini.');

  await apply('e2e10');
  await expect(page.getByText('Kode E2E10 aktif.')).toBeVisible();
  const subtotal = await amountOf(page, 'Subtotal (1 barang)');
  const discount = await amountOf(page, 'Diskon');
  const tax = await amountOf(page, 'Pajak');
  expect(discount).toBe(Math.floor(subtotal / 10));
  expect(await amountOf(page, 'Total (belum termasuk ongkir)')).toBe(subtotal - discount + tax);

  // The voucher lives on the server's cart, so it survives a reload.
  await page.reload();
  await expect(page.getByText('Kode E2E10 aktif.')).toBeVisible();

  await page.getByRole('button', { name: 'Hapus kode' }).click();
  await expect(field).toBeVisible();
  await expect(page.getByText('Diskon', { exact: true })).toHaveCount(0);
});
