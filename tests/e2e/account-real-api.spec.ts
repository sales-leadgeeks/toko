import type { APIRequestContext, Page } from '@playwright/test';

import { CSRF_PAIR, expect, registerWithRealApi, test } from './fixtures/real-api-auth.fixture';

/**
 * A customer looks after their account against the real toko-api: profile, address book, orders,
 * returns, support tickets and favorites. Every step reloads the page first and then checks what
 * it shows, so nothing passes on client state alone.
 */

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080/api/v1').replace(
  /\/$/,
  '',
);
const TENANT_ID = process.env.NEXT_PUBLIC_TENANT_ID?.trim();
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? '';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? '';
const PASSWORD = 'Password123!';
const RUN_ID = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const EMAIL = `e2e.account.${RUN_ID}@example.com`;

type Product = { id: string; title: string; slug: string; stock: number };
type Variant = { id: string; stock: number };

test.use({ serviceWorkers: 'block' });
test.describe.configure({ mode: 'serial' });

const headers = (token?: string) => ({
  ...CSRF_PAIR,
  ...(TENANT_ID ? { 'X-Tenant-ID': TENANT_ID } : {}),
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
});

async function call<T>(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  { token, data }: { token?: string; data?: unknown } = {},
): Promise<T> {
  const response = await request.fetch(`${API_URL}${path}`, {
    method,
    headers: headers(token),
    data,
  });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  const text = await response.text();
  return (text ? (JSON.parse(text) as { data: T }).data : undefined) as T;
}

/** Opens a page of the storefront and dismisses the cookie banner when it is there. */
async function open(page: Page, path: string) {
  await page.goto(path);
  const reject = page.getByRole('button', { name: 'Tolak Semua' });
  if (await reject.isVisible().catch(() => false)) await reject.click();
}

test.describe('Customer account (real API)', () => {
  let page: Page;
  let token: string;
  let product: Product;
  let order: { orderId: string; orderNumber: string };

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    page = await context.newPage();
    token = await registerWithRealApi(page, {
      name: 'E2E Akun',
      email: EMAIL,
      password: PASSWORD,
    });
  });

  test.afterAll(async () => {
    await page.context().close();
  });

  test('edits the profile', async () => {
    await open(page, '/account/profile');
    await page.getByLabel('Nama lengkap').fill('E2E Akun Baru');
    await page.getByLabel('Nomor telepon').fill('081234567890');
    await page.getByRole('button', { name: 'Simpan perubahan' }).click();
    await expect(page.getByText('Profil berhasil diperbarui.').first()).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Nama lengkap')).toHaveValue('E2E Akun Baru');
    await expect(page.getByLabel('Nomor telepon')).toHaveValue(/81234567890$/);
    // A new account has not confirmed its address, and the page must not claim otherwise.
    await expect(page.getByText('Email belum terverifikasi')).toBeVisible();
  });

  test('adds, changes and removes an address', async () => {
    await open(page, '/account/addresses');
    await expect(page.getByText('Belum ada alamat tersimpan')).toBeVisible();

    await page.getByRole('button', { name: 'Tambah alamat' }).click();
    const create = page.getByRole('dialog', { name: 'Tambah alamat' });
    await create.getByLabel('Nama penerima').fill('Penerima Satu');
    await create.getByLabel('Nomor telepon').fill('081234567890');
    await create.getByLabel('Alamat lengkap').fill('Jl. Jenderal Sudirman No. 1');
    await create.getByLabel('Provinsi').fill('DKI Jakarta');
    await create.getByLabel('Kota / Kabupaten').fill('Jakarta Selatan');
    await create.getByLabel('Kecamatan').selectOption('Setiabudi');
    await create.getByLabel('Kelurahan').selectOption('Karet');
    await expect(create.getByLabel('Kode pos')).toHaveValue('12920');
    await create.getByLabel(/^Detail alamat/).fill('Lantai 5');
    await create.getByRole('button', { name: 'Simpan alamat' }).click();
    await expect(create).toBeHidden();

    await page.reload();
    const card = (name: string) => page.locator('[data-address-item]').filter({ hasText: name });
    await expect(card('Penerima Satu')).toContainText('Jakarta Selatan, DKI Jakarta 12920');
    await expect(card('Penerima Satu')).toContainText('Lantai 5');

    await card('Penerima Satu').getByRole('button', { name: /^Ubah/ }).click();
    const edit = page.getByRole('dialog', { name: 'Ubah alamat' });
    await expect(edit.getByLabel('Kode pos')).toHaveValue('12920');
    await edit.getByLabel('Nama penerima').fill('Penerima Dua');
    await edit.getByLabel(/^Detail alamat/).fill('');
    await edit.getByRole('button', { name: 'Simpan perubahan' }).click();
    await expect(edit).toBeHidden();

    await page.reload();
    await expect(card('Penerima Dua')).toBeVisible();
    await expect(card('Penerima Satu')).toHaveCount(0);
    await expect(card('Penerima Dua')).not.toContainText('Lantai 5');

    await card('Penerima Dua')
      .getByRole('button', { name: /^Hapus/ })
      .click();
    const confirm = page.getByRole('dialog', { name: 'Hapus alamat' });
    await confirm.getByRole('button', { name: 'Hapus', exact: true }).click();
    await expect(confirm).toBeHidden();

    await page.reload();
    await expect(page.getByText('Belum ada alamat tersimpan')).toBeVisible();
  });

  test('keeps favorites in the account', async ({ request }) => {
    const products = await call<Product[]>(request, 'GET', '/products?limit=20&inStock=true');
    // `inStock` alone is not enough: it is also set for products whose variants are sold out.
    product = products.find(({ stock }) => stock > 0)!;

    await open(page, `/products/${product.slug}`);
    await page.getByRole('button', { name: 'Tambahkan ke favorit' }).first().click();
    await expect(page.getByRole('button', { name: 'Hapus dari favorit' }).first()).toBeVisible();

    await open(page, '/favorites');
    const card = page.getByTestId('product-card').filter({ hasText: product.title });
    await expect(card).toHaveCount(1);
    await page.reload();
    await expect(card).toHaveCount(1);

    await card.getByRole('button', { name: 'Hapus dari favorit' }).click();
    await expect(card).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(card).toHaveCount(0);
  });

  test('opens a placed order from the order list', async ({ request }) => {
    // Buying through the pages is covered by order-flow-real-api.spec.ts.
    const { variants } = await call<{ variants: Variant[] }>(
      request,
      'GET',
      `/products/${product.slug}`,
    );
    const address = await call<{ id: string }>(request, 'POST', '/users/me/addresses', {
      token,
      data: {
        receiverName: 'Penerima Pesanan',
        phone: '081234567890',
        addressLine1: 'Jl. Merdeka 1',
        city: 'Jakarta Selatan',
        province: 'DKI Jakarta',
        postalCode: '12920',
        country: 'ID',
        isDefault: true,
      },
    });
    const { cartId } = await call<{ cartId: string }>(request, 'POST', '/carts', {
      token,
      data: {},
    });
    await call(request, 'POST', `/carts/${cartId}/items`, {
      token,
      data: {
        productId: product.id,
        variantId: variants.find((variant) => variant.stock > 0)?.id ?? null,
        qty: 1,
      },
    });
    const [quote] = await call<{ service: string }[]>(
      request,
      'POST',
      `/carts/${cartId}/quote/shipping`,
      { token, data: { destination: 'Jakarta Selatan', courier: 'jne' } },
    );
    order = await call(request, 'POST', '/checkout', {
      token,
      data: {
        cartId,
        shippingAddressId: address.id,
        shippingService: `jne-${quote.service.toLowerCase().replace(/ /g, '-')}`,
        paymentMethod: 'bank_transfer',
      },
    });

    await open(page, '/account/orders');
    await page.reload();
    await expect(page.getByText(order.orderNumber, { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Detail', exact: true }).click();

    await expect(page).toHaveURL(new RegExp(`/account/orders/${order.orderId}$`));
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: order.orderNumber })).toBeVisible();
    await expect(page.getByText(product.title).first()).toBeVisible();
    await expect(page.getByText('Transfer Bank').first()).toBeVisible();
    await expect(page.getByText('Penerima Pesanan').first()).toBeVisible();
    // Codes of the API never reach the shopper.
    await expect(page.getByText(/bank_transfer|pending_payment/)).toHaveCount(0);
  });

  test('requests a return for a paid order', async ({ request }) => {
    test.skip(!ADMIN_EMAIL, 'Needs E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD to mark the order paid.');
    const admin = await call<{ accessToken: string }>(request, 'POST', '/auth/login', {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    await call(request, 'POST', `/admin/orders/${order.orderId}/confirm-payment`, {
      token: admin.accessToken,
      data: { note: 'Transfer dicek oleh uji E2E' },
    });

    await open(page, `/account/orders/${order.orderId}`);
    // The footer links to the empty form; this one belongs to the order.
    await page.locator(`a[href="/returns?orderId=${order.orderId}"]`).click();
    await expect(page).toHaveURL(new RegExp(`orderId=${order.orderId}`));
    // The order is already chosen.
    await expect(page.getByLabel('Pesanan', { exact: true })).toHaveValue(order.orderId);
    await page.getByLabel('Alasan').fill('Barang rusak');
    await page.getByLabel('Catatan (opsional)').fill(`Layar retak ${RUN_ID}`);
    await page.getByRole('button', { name: 'Kirim permintaan' }).click();
    await expect(page.getByText('Permintaan pengembalian terkirim.')).toBeVisible();

    await page.reload();
    const item = page.getByTestId('return-item');
    await expect(item).toHaveCount(1);
    await expect(item).toContainText(`Pesanan ${order.orderNumber}`);
    await expect(item).toContainText(`Layar retak ${RUN_ID}`);
    await expect(item).toContainText('Diajukan');
  });

  test('opens a support ticket and continues the conversation', async () => {
    await open(page, '/account/support');
    await page.getByLabel('Judul').fill(`Pesanan belum sampai ${RUN_ID}`);
    await page.getByLabel('Pesanan terkait (opsional)').selectOption({ value: order.orderId });
    await page.getByLabel('Ceritakan kendala Anda').fill('Mohon dicek.');
    await page.getByRole('button', { name: 'Buat tiket' }).click();
    await expect(page.getByText('Tiket terkirim.')).toBeVisible();

    await page.reload();
    const ticket = page.getByTestId('support-ticket');
    await expect(ticket).toContainText(`Pesanan ${order.orderNumber}`);
    await expect(ticket.getByRole('listitem')).toHaveText([/Mohon dicek\./]);

    await ticket.getByLabel('Tulis balasan').fill('Kurir tidak bisa dihubungi.');
    await ticket.getByRole('button', { name: 'Kirim', exact: true }).click();
    await expect(ticket.getByLabel('Tulis balasan')).toHaveValue('');

    await page.reload();
    await expect(ticket.getByRole('listitem')).toHaveText([
      /Mohon dicek\./,
      /Kurir tidak bisa dihubungi\./,
    ]);
  });
});
