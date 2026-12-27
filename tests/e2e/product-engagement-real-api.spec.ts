import type { Page } from '@playwright/test';

import { expect, registerWithRealApi, test } from './fixtures/real-api-auth.fixture';

/**
 * Reviews, Q&A and favorites against the real toko-api. These endpoints answer
 * raw rows (and `null` for an empty list), which mocks once hid.
 */

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080/api/v1').replace(
  /\/$/,
  '',
);
const TENANT_ID = process.env.NEXT_PUBLIC_TENANT_ID?.trim();
const RUN_ID = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

test.use({ serviceWorkers: 'block' });

/** Fails the test when a page read an API response it could not parse. */
function collectParseErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (/ZodError|invalid_type|invalid_union/.test(message.text())) errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));
  return errors;
}

test('a customer reviews, asks and votes on a product nobody has discussed yet', async ({
  page,
  request,
}) => {
  const parseErrors = collectParseErrors(page);
  const list = await request.get(`${API_URL}/products?limit=50`, {
    headers: TENANT_ID ? { 'X-Tenant-ID': TENANT_ID } : undefined,
  });
  const products = ((await list.json()) as { data: { slug: string; reviewCount: number }[] }).data;
  const product = products.find(({ reviewCount }) => reviewCount === 0);
  expect(product, 'the catalog needs a product without reviews').toBeDefined();
  const productPath = `/products/${product!.slug}`;

  // A guest sees empty states, not errors, and is asked to sign in.
  await page.goto(productPath);
  const accept = page.getByRole('button', { name: 'Terima Semua' });
  if (await accept.isVisible().catch(() => false)) await accept.click();
  await expect(page.getByRole('heading', { name: 'Belum ada ulasan' })).toBeVisible();
  await expect(page.locator('#main-content').getByTestId('qa-section')).toBeVisible();
  await expect(page.locator('#reviews').getByRole('link', { name: 'Masuk' })).toBeVisible();

  await registerWithRealApi(page, {
    name: 'E2E Pelanggan',
    email: `e2e.engagement.${RUN_ID}@example.com`,
    password: 'Password123!',
  });
  await page.goto('/favorites');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.goto(productPath);
  const comment = `Kualitasnya bagus sekali ${RUN_ID}`;
  await page.getByRole('radio', { name: '5 bintang' }).check();
  await page.getByLabel('Cerita Anda').fill(comment);
  await page.getByRole('button', { name: 'Kirim ulasan' }).click();
  await expect(page.getByRole('article', { name: 'Ulasan oleh Anda' })).toContainText(comment);
  await expect(page.getByText(/Anda sudah mengulas produk ini/)).toBeVisible();

  const question = `Apakah tersedia ukuran lain? ${RUN_ID}`;
  await page.getByRole('button', { name: 'Ajukan Pertanyaan' }).click();
  await page.getByLabel('Pertanyaan Anda').fill(question);
  await page.getByRole('button', { name: 'Ajukan Pertanyaan' }).click();
  const item = page.getByTestId('question-item').filter({ hasText: question });
  await expect(item).toBeVisible();

  const vote = item.getByRole('button', { name: /Bermanfaat/ });
  await vote.click();
  await expect(vote).toHaveAttribute('aria-pressed', 'true');
  await expect(vote).toContainText('(1)');
  await vote.click();
  await expect(vote).toHaveAttribute('aria-pressed', 'false');
  await expect(vote).toContainText('(0)');

  // Both survive a reload, so they came from the API and not from the cache.
  await page.reload();
  await expect(page.getByTestId('question-item').filter({ hasText: question })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Ulasan oleh Anda' })).toContainText(comment);

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Hapus ulasan ini' }).click();
  await expect(page.getByRole('heading', { name: 'Belum ada ulasan' })).toBeVisible();

  expect(parseErrors).toEqual([]);
});
