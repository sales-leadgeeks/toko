import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test';

export interface RealApiFixtures {
  authenticatedUser: void;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080/api/v1';

// The API's CSRF middleware only compares the header with the cookie value.
export const CSRF_PAIR = { 'X-CSRF-Token': 'e2e-csrf', Cookie: 'X-CSRF-Token=e2e-csrf' };

/**
 * Products that any spec can buy. `inStock` alone is not enough: it is also set for products whose
 * variants are sold out. Products made by a spec belong to that spec, which may sell them out while
 * the API still lists them from its cache; a database that saw many runs lists them first.
 */
export async function listSeededProducts<T extends { slug: string; stock: number }>(
  request: APIRequestContext,
): Promise<T[]> {
  const tenant = process.env.NEXT_PUBLIC_TENANT_ID;
  const found: T[] = [];
  for (let page = 1; page <= 20 && found.length < 3; page += 1) {
    const response = await request.get(`${API_URL}/products?limit=50&inStock=true&page=${page}`, {
      headers: tenant ? { 'X-Tenant-ID': tenant } : undefined,
    });
    const { data } = (await response.json()) as { data: T[] | null };
    if (!data?.length) break;
    found.push(...data.filter(({ slug, stock }) => stock > 0 && !slug.startsWith('e2e-')));
  }
  expect(found.length, 'the catalog needs seeded products in stock').toBeGreaterThan(0);
  return found;
}

export async function loginWithRealApi(page: Page, email: string, password: string) {
  await page.goto('/login');

  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.getByTestId('login-submit').click();

  await page.waitForURL('/', { timeout: 30_000 });

  const token = await page.evaluate(() => localStorage.getItem('accessToken'));
  if (!token) {
    throw new Error('Failed to get access token after login');
  }

  return token;
}

export async function registerWithRealApi(
  page: Page,
  userData: {
    name: string;
    email: string;
    password: string;
  },
) {
  await page.goto('/register');

  await page.fill('input[name="name"]', userData.name);
  await page.fill('input[name="email"]', userData.email);
  await page.fill('input[name="password"]', userData.password);
  await page.fill('input[name="confirmPassword"]', userData.password);
  await page.check('input[name="acceptTerms"]');
  await page.getByRole('button', { name: 'Daftar', exact: true }).click();

  await page.waitForURL('/', { timeout: 30_000 });

  const token = await page.evaluate(() => localStorage.getItem('accessToken'));
  if (!token) {
    throw new Error('Failed to get access token after registration');
  }

  return token;
}

export const test = base.extend<RealApiFixtures>({
  authenticatedUser: [
    async ({ page }, use) => {
      const testEmail = `test.${Date.now()}@example.com`;
      const testPassword = 'Password123!';

      await registerWithRealApi(page, {
        name: 'Test User',
        email: testEmail,
        password: testPassword,
      });

      await use();
    },
    { auto: false },
  ],
});

export { expect } from '@playwright/test';
