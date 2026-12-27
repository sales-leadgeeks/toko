import type { APIRequestContext, Page } from '@playwright/test';

import { CSRF_PAIR, expect, loginWithRealApi, test } from './fixtures/real-api-auth.fixture';

/**
 * What a customer pays, and what happens when the cart or the stock changes under their hands,
 * against the real toko-api. The products are made for each test, by the store owner that
 * scripts/ci/real-api-e2e.sh seeds.
 */

const EMAIL = process.env.E2E_ADMIN_EMAIL;
const OWNER_PASSWORD = process.env.E2E_ADMIN_PASSWORD;
const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080/api/v1').replace(
  /\/$/,
  '',
);
const TENANT_ID = process.env.NEXT_PUBLIC_TENANT_ID?.trim();
const PASSWORD = 'Password123!';

test.use({ serviceWorkers: 'block' });

let sequence = 0;
const unique = () => `${Date.now().toString(36)}${(sequence += 1)}`;

function apiClient(request: APIRequestContext, token?: string) {
  return async <T>(method: string, path: string, data?: unknown): Promise<T> => {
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
    expect(response.ok(), `${method} ${path}: ${text}`).toBe(true);
    return (text ? (JSON.parse(text) as { data: T }).data : undefined) as T;
  };
}
type Api = ReturnType<typeof apiClient>;

async function signIn(request: APIRequestContext, email: string, password: string): Promise<Api> {
  const { accessToken } = await apiClient(request)<{ accessToken: string }>('POST', '/auth/login', {
    email,
    password,
  });
  return apiClient(request, accessToken);
}

interface TestProduct {
  id: string;
  slug: string;
  title: string;
  variantId: string;
}

async function createProduct(owner: Api, name: string, stock: number): Promise<TestProduct> {
  const id = unique();
  const title = `${name} ${id}`;
  const slug = `e2e-cart-${id}`;
  await owner('POST', '/admin/products', {
    title,
    slug,
    price: 100_000,
    inStock: true,
    status: 'published',
    variants: [{ sku: `CART-${id}`.toUpperCase(), price: 100_000, stock, attributes: {} }],
  });
  const detail = await owner<{ id: string; variants: { id: string }[] }>(
    'GET',
    `/products/${slug}`,
  );
  return { id: detail.id, slug, title, variantId: detail.variants[0].id };
}

/** A customer with an address, signed in on `page`. */
async function newCustomer(page: Page, request: APIRequestContext, label: string): Promise<Api> {
  const email = `e2e.${label}.${unique()}@example.com`;
  await apiClient(request)('POST', '/auth/register', {
    name: `E2E ${label}`,
    email,
    password: PASSWORD,
  });
  const customer = await signIn(request, email, PASSWORD);
  await customer('POST', '/users/me/addresses', {
    receiverName: 'Budi Santoso',
    phone: '081234567890',
    addressLine1: 'Jl. Sudirman No. 1',
    city: 'Jakarta Selatan',
    province: 'DKI Jakarta',
    postalCode: '12920',
    country: 'ID',
    isDefault: true,
  });
  await page.route(/^https:\/\/app\.(sandbox\.)?midtrans\.com\//, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><p>gateway</p>' }),
  );
  await loginWithRealApi(page, email, PASSWORD);
  const reject = page.getByRole('button', { name: 'Tolak Semua' });
  if (await reject.isVisible().catch(() => false)) await reject.click();
  return customer;
}

async function addToCart(page: Page, { slug }: TestProduct) {
  await page.goto(`/products/${slug}`);
  await page.locator('#main-content').getByTestId('add-to-cart').click();
  await expect(page.getByText('Ditambahkan ke keranjang').first()).toBeVisible();
}

const storedCartId = (page: Page) =>
  page.evaluate(
    () =>
      (JSON.parse(localStorage.getItem('cart-storage') ?? '{}') as { state: { cartId: string } })
        .state.cartId,
  );

const payButton = (page: Page) => page.getByRole('button', { name: 'Bayar Sekarang', exact: true });
const cartLines = (page: Page) => page.getByTestId('cart-item');

let owner: Api;
test.beforeEach(async ({ request }) => {
  if (!EMAIL || !OWNER_PASSWORD) throw new Error('Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD');
  owner = await signIn(request, EMAIL, OWNER_PASSWORD);
});

test('stock sold during checkout is explained by the product, with the way to the cart', async ({
  page,
  request,
}) => {
  const product = await createProduct(owner, 'Lampu Meja', 1);
  const customer = await newCustomer(page, request, 'stock');
  await addToCart(page, product);
  await page.goto('/checkout');
  await expect(payButton(page)).toBeEnabled();

  await owner('PATCH', `/admin/inventory/${product.variantId}`, { stock: 0 });
  await payButton(page).click();

  await expect(
    page.locator('#main-content').getByText(`Stok ${product.title} tidak mencukupi.`),
  ).toBeVisible();
  expect(await customer('GET', '/orders')).toEqual([]);

  await page.getByRole('link', { name: 'Buka keranjang', exact: true }).click();
  await cartLines(page).getByRole('button', { name: 'Tambah jumlah' }).click();
  const refused = page.getByText('Gagal memperbarui jumlah').locator('xpath=..');
  await expect(refused).toContainText(`Stok ${product.title} tidak mencukupi.`);
});

test('an order holds only what the customer has seen, and leaves the cart completely', async ({
  page,
  request,
}) => {
  const [first, second] = [
    await createProduct(owner, 'Piring', 5),
    await createProduct(owner, 'Gelas', 5),
  ];
  const customer = await newCustomer(page, request, 'other-device');
  await addToCart(page, first);
  await page.goto('/checkout');
  await expect(payButton(page)).toBeEnabled();

  // The customer adds something on their phone.
  await customer('POST', `/carts/${await storedCartId(page)}/items`, {
    productId: second.id,
    variantId: second.variantId,
    qty: 1,
  });
  await payButton(page).click();
  await expect(page.getByText(/Isi keranjang Anda berubah/)).toBeVisible();
  expect(await customer('GET', '/orders')).toEqual([]);

  await expect(payButton(page)).toBeEnabled();
  await payButton(page).click();
  await expect(page).not.toHaveURL(/\/checkout$/);
  expect(await customer('GET', '/orders')).toMatchObject([{ itemCount: 2 }]);
  await page.goto('/cart');
  await expect(page.getByRole('heading', { name: 'Keranjang belanja kosong' })).toBeVisible();
});

test('a running flash sale counts on every way into the cart, and only while it runs', async ({
  page,
  request,
}) => {
  const product = await createProduct(owner, 'Teko', 20);
  const now = Date.now();
  const sale = await owner<{ id: string }>('POST', '/admin/flash-sales', {
    name: `E2E Obral ${unique()}`,
    slug: `e2e-obral-${unique()}`,
    status: 'ACTIVE',
    startsAt: new Date(now - 3_600_000).toISOString(),
    endsAt: new Date(now + 3_600_000).toISOString(),
    items: [{ productId: product.id, salePrice: 75_000 }],
  });
  const endSale = () => owner('PATCH', `/admin/flash-sales/${sale.id}`, { status: 'ENDED' });

  try {
    const customer = await newCustomer(page, request, 'sale');

    // The card in the list. The server may show sales that are half a minute old.
    const card = page.getByTestId('product-card').filter({ hasText: product.title });
    await expect(async () => {
      await page.goto(`/products?q=${encodeURIComponent(product.title)}`);
      await expect(card).toContainText('Rp 75.000', { timeout: 5_000 });
    }).toPass({ timeout: 90_000 });
    await expect(card).toContainText('-25%');
    await card.getByRole('button', { name: 'Keranjang' }).click();
    await expect(page.getByText('Ditambahkan ke keranjang').first()).toBeVisible();
    await page.goto('/cart');
    await expect(cartLines(page)).toContainText('75.000');

    // Parked and taken back.
    await cartLines(page).getByRole('button', { name: 'Simpan Nanti' }).click();
    const saved = page.getByTestId('saved-item');
    await expect(saved).toContainText('75.000');
    await saved.getByRole('button', { name: 'Pindahkan ke keranjang' }).click();
    await expect(saved).toBeHidden();
    await expect(cartLines(page)).toContainText('75.000');

    // Ordered, and ordered again.
    await page.goto('/checkout');
    await expect(payButton(page)).toBeEnabled();
    await payButton(page).click();
    await expect(page).not.toHaveURL(/\/checkout$/);
    const [order] = await customer<{ id: string }[]>('GET', '/orders');
    await page.goto(`/order/confirmation/${order.id}`);
    await page.getByRole('button', { name: 'Beli lagi' }).click();
    await expect(page).toHaveURL(/\/cart$/);
    await expect(cartLines(page)).toContainText('75.000');

    // After the sale the same steps cost the regular price, and the page says so.
    await cartLines(page).getByRole('button', { name: 'Simpan Nanti' }).click();
    await expect(saved).toBeVisible();
    await endSale();
    await page.reload();
    await expect(saved).toContainText('100.000');
    await saved.getByRole('button', { name: 'Pindahkan ke keranjang' }).click();
    await expect(cartLines(page)).toContainText('100.000');
  } finally {
    await endSale();
  }
});
