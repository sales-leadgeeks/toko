import type { APIRequestContext, Page } from '@playwright/test';

import {
  CSRF_PAIR,
  expect,
  registerWithRealApi,
  test,
  isSeededAndInStock,
} from './fixtures/real-api-auth.fixture';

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

function apiFor(request: APIRequestContext) {
  return async <T>(
    method: 'GET' | 'POST' | 'PUT',
    path: string,
    { token, data }: { token?: string; data?: unknown } = {},
  ): Promise<T> => {
    const response = await request.fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...CSRF_PAIR,
        ...(TENANT_ID ? { 'X-Tenant-ID': TENANT_ID } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      data,
    });
    const text = await response.text();
    expect(response.ok(), `${method} ${path}: ${text}`).toBe(true);
    return (text ? (JSON.parse(text) as { data: T }).data : undefined) as T;
  };
}

async function amountOf(page: Page, label: string): Promise<number> {
  const row = page.getByText(label, { exact: true }).locator('xpath=..');
  return Number(((await row.textContent()) ?? '').replace(label, '').replace(/\D/g, ''));
}

test('a customer applies, is refused and removes a voucher', async ({ page, request }) => {
  const response = await request.get(`${API_URL}/products?limit=50&inStock=true`, {
    headers: TENANT_ID ? { 'X-Tenant-ID': TENANT_ID } : undefined,
  });
  const { data } = (await response.json()) as { data: { slug: string; stock: number }[] };
  const product = data.find(isSeededAndInStock)!;

  await registerWithRealApi(page, {
    name: 'E2E Voucher',
    email: `e2e.voucher.${Date.now().toString(36)}@example.com`,
    password: 'Password123!',
  });
  await page.goto(`/products/${product.slug}`);
  const accept = page.getByRole('button', { name: 'Terima Semua' });
  if (await accept.isVisible().catch(() => false)) await accept.click();
  await page.locator('#main-content').getByTestId('add-to-cart').click();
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

test('an order that became dearer waits for the customer', async ({ page, request }) => {
  const adminEmail = process.env.E2E_ADMIN_EMAIL ?? '';
  test.skip(!adminEmail, 'Needs E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD to end a voucher.');
  const api = apiFor(request);
  const code = `E2ELAPSE${Date.now().toString(36).toUpperCase()}`;
  const { accessToken: admin } = await api<{ accessToken: string }>('POST', '/auth/login', {
    data: { email: adminEmail, password: process.env.E2E_ADMIN_PASSWORD },
  });
  const voucher = { code, kind: 'percent', percentBps: 1000, value: 0, minSpend: 0 };
  await api('POST', '/admin/vouchers', { token: admin, data: voucher });

  const token = await registerWithRealApi(page, {
    name: 'E2E Total',
    email: `e2e.total.${Date.now().toString(36)}@example.com`,
    password: 'Password123!',
  });
  await api('POST', '/users/me/addresses', {
    token,
    data: {
      receiverName: 'Penerima Total',
      phone: '081234567890',
      addressLine1: 'Jl. Merdeka 1',
      city: 'Jakarta Selatan',
      province: 'DKI Jakarta',
      postalCode: '12920',
      country: 'ID',
      isDefault: true,
    },
  });
  const products = await api<{ slug: string; stock: number }[]>('GET', '/products?inStock=true');
  await page.goto(`/products/${products.find(isSeededAndInStock)!.slug}`);
  const accept = page.getByRole('button', { name: 'Terima Semua' });
  if (await accept.isVisible().catch(() => false)) await accept.click();
  await page.locator('#main-content').getByTestId('add-to-cart').click();
  await expect(page.getByRole('button', { name: /Buka keranjang berisi 1 barang/ })).toBeVisible();

  const pay = page.getByRole('button', { name: 'Bayar Sekarang', exact: true });
  const summary = page.locator('#checkout-order-summary');
  const totalShown = async () =>
    Number(
      (
        (await summary
          .getByText('Total', { exact: true })
          .locator('xpath=following-sibling::span')
          .textContent()) ?? ''
      ).replace(/\D/g, ''),
    );
  /** Applies the voucher at checkout and ends it after the customer has ordered. */
  const orderWithLapsedVoucher = async () => {
    await page.goto('/checkout');
    await page.getByLabel('Masukkan kode').fill(code);
    await page.getByRole('button', { name: 'Terapkan' }).click();
    await expect(page.getByText(`Kode ${code} aktif.`)).toBeVisible();
    await expect(summary.getByText('Diskon', { exact: true })).toBeVisible();
    await expect(pay).toBeEnabled();
    const total = await totalShown();
    // Ends while the order is on its way, so no refresh of the page can show it first.
    await page.route(`${API_URL}/checkout`, async (route) => {
      if (route.request().method() === 'POST') {
        await api('PUT', `/admin/vouchers/${code}`, {
          token: admin,
          data: { ...voucher, validTo: '2020-01-01T00:00:00Z' },
        });
      }
      await route.continue();
    });
    await pay.click();
    const dialog = page.getByRole('dialog', { name: 'Total pesanan berubah' });
    await expect(dialog).toBeVisible();
    await page.unroute(`${API_URL}/checkout`);
    await expect(page).toHaveURL(/\/checkout$/);
    return { dialog, total };
  };
  type Order = { id: string; status: string; total: number };
  const orders = () => api<Order[]>('GET', '/orders', { token });

  // First they change their mind: the order goes, the cart stays.
  const first = await orderWithLapsedVoucher();
  await first.dialog.getByRole('button', { name: 'Batalkan pesanan' }).click();
  await expect(first.dialog).toBeHidden();
  expect(await orders()).toMatchObject([{ status: 'cancelled' }]);
  await expect(page.getByText(new RegExp(`${code}.*tidak`))).toBeVisible();
  await expect.poll(totalShown).toBeGreaterThan(first.total);
  await page.getByRole('button', { name: 'Hapus kode' }).click();

  // Then they accept: only now the payment page opens, and it asks for the new total.
  await api('PUT', `/admin/vouchers/${code}`, { token: admin, data: voucher });
  await page.route(/^https:\/\/app\.(sandbox\.)?midtrans\.com\//, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><p>gateway</p>' }),
  );
  const second = await orderWithLapsedVoucher();
  const order = (await orders()).find(({ status }) => status === 'pending_payment')!;
  expect(order.total).toBeGreaterThan(second.total);
  await second.dialog.getByRole('button', { name: /^Bayar Rp/ }).click();
  await expect(page).not.toHaveURL(/\/checkout$/);

  await page.goto(`/checkout/review?orderId=${order.id}`);
  await expect(
    page
      .locator('#checkout-review-summary')
      .getByText('Total', { exact: true })
      .locator('xpath=following-sibling::span'),
  ).toHaveText(new RegExp(order.total.toLocaleString('id-ID').replace(/\./g, '\\.')));
});
