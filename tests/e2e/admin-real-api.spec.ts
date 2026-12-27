import type { APIRequestContext, Page } from '@playwright/test';

import { CSRF_PAIR, expect, loginWithRealApi, test } from './fixtures/real-api-auth.fixture';

/**
 * Admin journeys against the real toko-api, signed in as the store owner that
 * scripts/ci/real-api-e2e.sh seeds. Each journey does its work in the browser and checks the result
 * where it matters: on the public API, or as the customer. Everything a test needs besides the
 * step under test (a product, a customer, an order) is created through the API first, so tests do
 * not depend on each other or on seeded catalog rows.
 */

const EMAIL = process.env.E2E_ADMIN_EMAIL;
const PASSWORD = process.env.E2E_ADMIN_PASSWORD;
const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080/api/v1').replace(
  /\/$/,
  '',
);
const TENANT_ID = process.env.NEXT_PUBLIC_TENANT_ID?.trim();
const CUSTOMER_PASSWORD = 'Password123!';

test.use({ serviceWorkers: 'block' });

let sequence = 0;
/** Unique across projects, repeats and earlier runs on the same database. */
const unique = () => `${Date.now().toString(36)}${(sequence += 1)}`;

/** A small API client; `token` acts as that user. */
function apiClient(request: APIRequestContext, token?: string) {
  return async (method: string, path: string, data?: unknown) => {
    const response = await request.fetch(`${API_URL}${path}`, {
      method,
      data,
      headers: {
        ...CSRF_PAIR,
        ...(TENANT_ID ? { 'X-Tenant-ID': TENANT_ID } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    const text = await response.text();
    const body = text.startsWith('{') ? JSON.parse(text) : null;
    return { status: response.status(), data: body?.data, error: body?.error };
  };
}
type Api = ReturnType<typeof apiClient>;

async function signIn(request: APIRequestContext, email: string, password: string): Promise<Api> {
  const { data } = await apiClient(request)('POST', '/auth/login', { email, password });
  return apiClient(request, data.accessToken);
}

async function registerCustomer(request: APIRequestContext, label: string) {
  const email = `e2e.${label}.${unique()}@example.com`;
  await apiClient(request)('POST', '/auth/register', {
    name: `E2E ${label}`,
    email,
    password: CUSTOMER_PASSWORD,
  });
  return { email, api: await signIn(request, email, CUSTOMER_PASSWORD) };
}

async function createProduct(owner: Api, stock = 20) {
  const id = unique();
  const title = `E2E Admin ${id}`;
  const created = await owner('POST', '/admin/products', {
    title,
    slug: `e2e-admin-${id}`,
    price: 100_000,
    inStock: true,
    status: 'published',
    variants: [{ sku: `E2E-${id}`.toUpperCase(), price: 100_000, stock, attributes: {} }],
  });
  expect(created.status).toBe(201);
  return { ...(created.data as { id: string; slug: string }), title };
}

async function placeOrder(customer: Api, product: { id: string; slug: string }) {
  const address = await customer('POST', '/users/me/addresses', {
    receiverName: 'Budi Santoso',
    phone: '081234567890',
    addressLine1: 'Jl. Sudirman No. 1',
    city: 'Jakarta Selatan',
    province: 'DKI Jakarta',
    postalCode: '12920',
    country: 'ID',
    isDefault: true,
  });
  const cartId = (await customer('POST', '/carts', {})).data.cartId;
  const [variant] = (await customer('GET', `/products/${product.slug}`)).data.variants;
  await customer('POST', `/carts/${cartId}/items`, {
    productId: product.id,
    variantId: variant.id,
    qty: 1,
  });
  const [quote] = (
    await customer('POST', `/carts/${cartId}/quote/shipping`, {
      destination: 'Jakarta Selatan',
      courier: 'jne',
    })
  ).data;
  const order = await customer('POST', '/checkout', {
    cartId,
    shippingAddressId: address.data.id,
    shippingService: `jne-${quote.service.toLowerCase().replace(/ /g, '-')}`,
    paymentMethod: 'bank_transfer',
  });
  expect(order.status).toBe(201);
  return order.data.orderId as string;
}

async function openAdmin(page: Page, path: string) {
  await page.goto(path);
  const reject = page.getByRole('button', { name: 'Tolak Semua' });
  if (await reject.isVisible().catch(() => false)) await reject.click();
}

const orderRow = (page: Page, orderId: string) =>
  page.locator(`[data-testid="admin-order-row"][data-order-id="${orderId}"]`);

async function changeOrderStatus(page: Page, orderId: string, target: string) {
  await orderRow(page, orderId).getByTestId('admin-order-status-select').click();
  await page.getByTestId(`admin-order-status-option-${target}`).click();
}

/** A `datetime-local` value `hours` from now, in WIB. */
const wib = (hours: number) =>
  new Date(Date.now() + (hours + 7) * 3_600_000).toISOString().slice(0, 16);

test.beforeEach(async ({ page }) => {
  if (!EMAIL || !PASSWORD) throw new Error('Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD');
  await page.addInitScript(() => localStorage.setItem('push-banner-dismissed', 'true'));
  await loginWithRealApi(page, EMAIL, PASSWORD);
});

test('a product is created, edited and archived', async ({ page, request }) => {
  const visitor = apiClient(request);
  const id = unique();
  const title = `E2E Kemeja ${id}`;
  const slug = `e2e-kemeja-${id}`;

  await openAdmin(page, '/admin/products/new');
  await page.locator('#product-title').fill(title);
  await expect(page.locator('#product-slug')).toHaveValue(slug);
  await page.locator('#product-price').fill('150000');
  await page.getByRole('button', { name: 'Tambah varian' }).click();
  await page.locator('#variant-sku-0').fill(`KEMEJA-${id}`.toUpperCase());
  await page.locator('#variant-stock-0').fill('7');
  await page.getByTestId('product-form-submit').click();
  await expect(page).toHaveURL(/\/admin\/products$/);
  expect((await visitor('GET', `/products/${slug}`)).data).toMatchObject({ title, price: 150000 });

  await page.goto(`/admin/products?q=${encodeURIComponent(title)}`);
  await page.getByTestId('admin-product-edit').click();
  await expect(page.locator('#product-title')).toHaveValue(title);
  // Stock that is sold while the form is open stays sold.
  const owner = await signIn(request, EMAIL!, PASSWORD!);
  const [variant] = (await visitor('GET', `/products/${slug}`)).data.variants;
  await owner('PATCH', `/admin/inventory/${variant.id}`, { stock: 4 });
  await page.locator('#product-price').fill('125000');
  await page.getByTestId('product-form-submit').click();
  await expect(page).toHaveURL(/\/admin\/products$/);
  // Customers pay the price of the variant.
  expect((await visitor('GET', `/products/${slug}`)).data).toMatchObject({
    price: 125_000,
    variants: [{ price: 125_000, stock: 4, attributes: variant.attributes }],
  });

  await page.goto(`/admin/products?q=${encodeURIComponent(title)}`);
  await page.getByTestId('admin-product-edit').click();
  await page.getByTestId('product-form-status').click();
  await page.getByRole('option', { name: 'Diarsipkan' }).click();
  await page.getByTestId('product-form-submit').click();
  await expect(page).toHaveURL(/\/admin\/products$/);
  expect((await visitor('GET', `/products/${slug}`)).status).toBe(404);
  await page.goto(`/admin/products?q=${encodeURIComponent(title)}&status=archived`);
  await expect(page.getByTestId('admin-product-row')).toHaveCount(1);
});

test('a category is created, renamed and deleted', async ({ page, request }) => {
  const visitor = apiClient(request);
  const name = `E2E Kategori ${unique()}`;
  const slugs = async () =>
    ((await visitor('GET', '/categories')).data as { slug: string; name: string }[]).map(
      (category) => category.name,
    );

  await openAdmin(page, '/admin/categories');
  await page.getByRole('button', { name: 'Tambah Kategori' }).first().click();
  await page.getByLabel('Nama', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Buat', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await slugs()).toContain(name);

  await page.getByRole('button', { name: `Ubah ${name}`, exact: true }).click();
  await page.getByLabel('Nama', { exact: true }).fill(`${name} Baru`);
  await page.getByRole('button', { name: 'Perbarui' }).click();
  await expect(page.getByRole('button', { name: `Ubah ${name} Baru` })).toBeVisible();

  await page.getByRole('button', { name: `Hapus ${name} Baru` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hapus' }).click();
  await expect(page.getByRole('button', { name: `Ubah ${name} Baru` })).toHaveCount(0);
  expect(await slugs()).not.toContain(`${name} Baru`);
});

test('a voucher works in a cart until it is ended', async ({ page, request }) => {
  const owner = await signIn(request, EMAIL!, PASSWORD!);
  const visitor = apiClient(request);
  const product = await createProduct(owner);
  const code = `E2E${unique()}`.toUpperCase();
  const cartId = (await visitor('POST', '/carts', {})).data.cartId;
  const [variant] = (await visitor('GET', `/products/${product.slug}`)).data.variants;
  await visitor('POST', `/carts/${cartId}/items`, {
    productId: product.id,
    variantId: variant.id,
    qty: 1,
  });
  const apply = () => visitor('POST', `/carts/${cartId}/apply-voucher`, { code });

  await openAdmin(page, '/admin/vouchers');
  await page.getByRole('button', { name: 'Buat Voucher' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Kode').fill(code);
  await dialog.getByLabel('Potongan (%)').fill('100,5');
  await dialog.getByRole('button', { name: 'Buat', exact: true }).click();
  await expect(dialog.getByText('Isi persentase antara 0,01 dan 100.')).toBeVisible();
  await dialog.getByLabel('Potongan (%)').fill('12,5');
  await dialog.getByLabel('Berlaku sampai (WIB)').fill(wib(24));
  await dialog.getByRole('button', { name: 'Buat', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole('textbox', { name: 'Cari voucher' }).fill(code);
  const row = page.getByTestId('admin-voucher-row').filter({ hasText: code });
  await expect(row).toContainText('12,5%');
  expect((await apply()).status).toBe(200);
  expect((await visitor('GET', `/carts/${cartId}`)).data.pricing.discount).toBe(12_500);

  // The same code again is refused next to the field.
  await page.getByRole('button', { name: 'Buat Voucher' }).first().click();
  await dialog.getByLabel('Kode').fill(code);
  await dialog.getByLabel('Potongan (%)').fill('5');
  await dialog.getByRole('button', { name: 'Buat', exact: true }).click();
  await expect(dialog.getByText('Kode ini sudah dipakai voucher lain.')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Buang perubahan' }).click();

  await row.getByRole('button', { name: `Akhiri ${code} sekarang` }).click();
  await dialog.getByRole('button', { name: 'Akhiri sekarang' }).click();
  await expect(row).toContainText('Berakhir');
  await visitor('DELETE', `/carts/${cartId}/voucher`);
  expect((await apply()).status).toBe(400);

  await row.getByRole('button', { name: `Hapus ${code}` }).click();
  await dialog.getByRole('button', { name: 'Hapus' }).click();
  await expect(row).toHaveCount(0);
});

test('a flash sale goes live for customers and can be ended', async ({ page, request }) => {
  const owner = await signIn(request, EMAIL!, PASSWORD!);
  const visitor = apiClient(request);
  const product = await createProduct(owner);
  const name = `E2E Flash ${unique()}`;
  const live = async () =>
    ((await visitor('GET', '/flash-sales')).data as { name: string; items: object[] }[]).find(
      (sale) => sale.name === name,
    );

  await openAdmin(page, '/admin/flash-sales/new');
  await page.getByLabel('Nama', { exact: true }).fill(name);
  await page.getByLabel('Mulai (WIB)').fill(wib(-1));
  await page.getByLabel('Selesai (WIB)').fill(wib(2));
  await page.getByLabel('Status').click();
  await page.getByRole('option', { name: 'Aktif' }).click();
  await page.getByRole('button', { name: 'Tambah Produk' }).click();
  await page.getByRole('searchbox', { name: 'Cari nama produk' }).fill(product.title);
  await page.getByRole('button', { name: `Tambah ${product.title}` }).click();
  await page.getByRole('button', { name: 'Selesai', exact: true }).click();
  await page.getByLabel('Harga Promo (Rp)').fill('100000');
  await page.getByRole('button', { name: 'Buat Flash Sale' }).click();
  await expect(page.getByText('Harga promo harus lebih rendah dari harga normal.')).toBeVisible();
  await page.getByLabel('Harga Promo (Rp)').fill('75000');
  await page.getByRole('button', { name: 'Buat Flash Sale' }).click();

  await expect(page).toHaveURL(/\/admin\/flash-sales\/[0-9a-f-]{36}\/edit$/);
  await expect(page.getByTestId('flash-sale-state')).toHaveAttribute('data-state', 'live');
  expect((await live())?.items).toEqual([
    expect.objectContaining({ productId: product.id, salePrice: 75_000 }),
  ]);

  // The product's own page sells at the sale price too, and the API charges it.
  await page.goto(`/products/${product.slug}`);
  await expect(page.locator('#main-content').getByTestId('product-price')).toContainText('75.000');
  const added = page.waitForResponse((response) => /\/carts\/[^/]+\/items$/.test(response.url()));
  await page.locator('#main-content').getByTestId('add-to-cart').click();
  await added;
  await page.goto('/cart');
  await expect(page.getByTestId('cart-item').filter({ hasText: product.title })).toContainText(
    '75.000',
  );
  await page.goBack();
  await page.goBack();

  await page.getByRole('button', { name: 'Berakhir', exact: true }).click();
  await expect(page.getByTestId('flash-sale-state')).toHaveAttribute('data-state', 'ended');
  expect(await live()).toBeUndefined();
});

test('stock is counted per variant', async ({ page, request }) => {
  const owner = await signIn(request, EMAIL!, PASSWORD!);
  const product = await createProduct(owner, 20);

  await openAdmin(page, '/admin/inventory');
  await page.getByRole('searchbox', { name: 'Cari nama produk atau SKU' }).fill(product.title);
  const row = page.getByTestId('inventory-row');
  await expect(row).toHaveCount(1);
  await row.getByRole('textbox').fill('3');
  await row.getByRole('button', { name: 'Simpan' }).click();
  await expect(row).toHaveAttribute('data-stock-status', 'low');
  await expect(row).toContainText('3 tersedia');
  expect(
    (await apiClient(request)('GET', `/products/${product.slug}`)).data.variants[0].stock,
  ).toBe(3);
});

test('an order goes from a manual payment to shipped', async ({ page, request }) => {
  const owner = await signIn(request, EMAIL!, PASSWORD!);
  const customer = await registerCustomer(request, 'pembeli');
  const orderId = await placeOrder(customer.api, await createProduct(owner));

  await openAdmin(page, `/admin/orders?q=${encodeURIComponent(customer.email)}`);
  const row = orderRow(page, orderId);
  const badge = row.getByTestId('order-status-badge');
  await expect(badge).toHaveAttribute('data-status', 'PENDING_PAYMENT');

  await row.getByTestId('admin-order-confirm-payment').click();
  await page.getByLabel('Catatan (opsional)').fill('Transfer BCA');
  await page.getByTestId('confirm-payment-submit').click();
  await expect(badge).toHaveAttribute('data-status', 'PAID');

  await row.getByTestId('admin-order-create-shipment').click();
  const dialog = page.getByRole('dialog');
  // The customer chose JNE at checkout.
  await expect(dialog.getByLabel('Kurir')).toContainText('JNE');
  await dialog.getByLabel('Nomor resi').fill(`E2E${unique()}`);
  await dialog.getByRole('button', { name: 'Buat pengiriman' }).click();
  await expect(badge).toHaveAttribute('data-status', 'PACKED');

  await changeOrderStatus(page, orderId, 'SHIPPED');
  await expect(badge).toHaveAttribute('data-status', 'SHIPPED');
  expect((await customer.api('GET', `/orders/${orderId}`)).data.status).toMatch(/shipped/i);

  await page.goto(`/admin/orders?order=${orderId}`);
  const download = page.waitForEvent('download');
  await page.getByTestId('admin-order-invoice').click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
});

test('cancelling a paid order leads to the refund that has to be made', async ({
  page,
  request,
}) => {
  const owner = await signIn(request, EMAIL!, PASSWORD!);
  const customer = await registerCustomer(request, 'batal');
  const orderId = await placeOrder(customer.api, await createProduct(owner));
  const confirmed = await owner('POST', `/admin/orders/${orderId}/confirm-payment`, { note: '' });
  expect(confirmed.status).toBe(200);

  await openAdmin(page, `/admin/orders?q=${encodeURIComponent(customer.email)}`);
  await changeOrderStatus(page, orderId, 'CANCELLED');
  await page.getByTestId('order-status-confirm').click();
  await expect(orderRow(page, orderId)).toContainText('Perlu pengembalian dana');
  await page.getByTestId('refund-needed-notice').getByRole('link').click();

  await expect(page).toHaveURL(/\/admin\/refunds$/);
  const refund = page.getByTestId('admin-refund-row').filter({ hasText: customer.email });
  await refund.getByRole('button', { name: 'Tandai sudah dikembalikan' }).click();
  await page.getByRole('button', { name: 'Ya, sudah dikembalikan' }).click();
  await expect(refund).toHaveCount(0);
  expect((await owner('GET', `/admin/orders/${orderId}`)).data.paymentStatus).toBe('REFUNDED');
});

test('a return is approved and received', async ({ page, request }) => {
  const owner = await signIn(request, EMAIL!, PASSWORD!);
  const customer = await registerCustomer(request, 'retur');
  const orderId = await placeOrder(customer.api, await createProduct(owner));
  await owner('POST', `/admin/orders/${orderId}/confirm-payment`, { note: '' });
  const reason = `Ukuran salah ${unique()}`;
  const created = await customer.api('POST', `/orders/${orderId}/returns`, { reason });
  expect(created.status).toBe(201);
  const status = async () => (await customer.api('GET', `/returns/${created.data.id}`)).data.status;

  await openAdmin(page, '/admin/returns');
  const row = page.locator(`[data-return-id="${created.data.id}"]`);
  await expect(row).toContainText(reason);
  await expect(row).not.toContainText(orderId);
  await row.getByTestId('admin-return-status-APPROVED').click();
  await expect(row.getByTestId('admin-return-status')).toHaveAttribute('data-status', 'APPROVED');
  expect(await status()).toBe('APPROVED');
  await expect(row.getByTestId('admin-return-refund')).toBeEnabled();
  await row.getByTestId('admin-return-status-RECEIVED').click();
  await expect(row.getByTestId('admin-return-status')).toHaveAttribute('data-status', 'RECEIVED');
  expect(await status()).toBe('RECEIVED');
});

test('a support reply reaches the customer', async ({ page, request }) => {
  const customer = await registerCustomer(request, 'tiket');
  const subject = `Pertanyaan ${unique()}`;
  const ticket = await customer.api('POST', '/support/tickets', {
    subject,
    message: 'Apakah stok masih ada?',
  });

  await openAdmin(page, '/admin/support');
  const card = page.locator(`[data-ticket-id="${ticket.data.id}"]`);
  const toggle = card.getByRole('button', { name: subject });
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  await expect(card.getByText('Apakah stok masih ada?')).toBeVisible();
  await card.getByLabel('Balas pelanggan').fill('Masih, silakan dipesan.');
  await card.getByRole('button', { name: 'Kirim balasan' }).click();
  await expect(card.getByText('Masih, silakan dipesan.')).toBeVisible();
  await expect(card.getByTestId('admin-ticket-status')).toHaveAttribute(
    'data-status',
    'PENDING_CUSTOMER',
  );
  const messages = (await customer.api('GET', `/support/tickets/${ticket.data.id}/messages`)).data;
  expect(messages.at(-1)).toMatchObject({
    authorType: 'agent',
    message: 'Masih, silakan dipesan.',
  });
});

test('a role change takes effect, also on the person making it', async ({
  page,
  request,
  browser,
}) => {
  const owner = await signIn(request, EMAIL!, PASSWORD!);
  const member = await registerCustomer(request, 'staf');
  const me = async () => (await member.api('GET', '/auth/me')).data;

  await openAdmin(page, '/admin/staff');
  await page.getByLabel('Email', { exact: true }).fill(member.email);
  await page.getByLabel('Peran', { exact: true }).selectOption('admin');
  await page.getByRole('button', { name: 'Tambah staf' }).click();
  await expect.poll(async () => (await me()).role).toBe('admin');

  // The new admin takes a smaller role: menu and page follow without signing in again.
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const own = await context.newPage();
  await own.addInitScript(() => localStorage.setItem('push-banner-dismissed', 'true'));
  await loginWithRealApi(own, member.email, CUSTOMER_PASSWORD);
  await openAdmin(own, '/admin/staff');
  const ownRow = own.getByTestId('staff-row').filter({ hasText: member.email });
  await expect(own.getByTestId('staff-row').first()).toBeVisible();
  while (!(await ownRow.isVisible())) {
    const next = own.getByRole('button', { name: 'Halaman berikutnya' });
    await expect(next).toBeEnabled();
    await next.click();
    await expect(own.getByRole('status')).toHaveCount(0);
  }
  await ownRow.getByRole('button', { name: /^Ubah peran/ }).click();
  await own.getByRole('dialog').getByRole('combobox').selectOption('support');
  await own.getByRole('dialog').getByRole('button', { name: 'Ubah peran' }).click();
  await expect(own.getByTestId('admin-forbidden')).toBeVisible();
  expect((await me()).role).toBe('support');
  await own.goto('/admin/support');
  await expect(own.getByRole('heading', { level: 1, name: 'Dukungan' })).toBeVisible();
  await context.close();

  const revoked = await owner('DELETE', `/admin/staff/${(await me()).id}`);
  expect(revoked.status).toBeLessThan(300);
  expect((await me()).role).toBe('customer');
});
