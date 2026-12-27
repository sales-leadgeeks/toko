import { readFile } from 'node:fs/promises';

import type { Page } from '@playwright/test';

import { expect, registerWithRealApi, test } from './fixtures/real-api-auth.fixture';

/**
 * Token refresh, an expired session and the data rights of an account against the real toko-api
 * (ADR-011, docs/contracts/privacy.md). Every test registers its own throwaway user.
 */

const PASSWORD = 'Password123!';

test.use({ serviceWorkers: 'block' });

async function registerThrowaway(page: Page, label: string) {
  const email = `e2e.${label}.${Date.now().toString(36)}@example.com`;
  await registerWithRealApi(page, { name: `E2E ${label}`, email, password: PASSWORD });
  await page.getByRole('button', { name: 'Tolak Semua' }).click();
  return email;
}

/** Breaks the signature, so the API answers 401 as it does for an expired token. */
async function spoilAccessToken(page: Page) {
  await page.evaluate(() => {
    const token = localStorage.getItem('accessToken')!;
    localStorage.setItem('accessToken', `${token.slice(0, -6)}aaaaaa`);
  });
}

function countRefreshes(page: Page) {
  const statuses: number[] = [];
  page.on('response', (response) => {
    if (response.url().endsWith('/auth/refresh')) statuses.push(response.status());
  });
  return statuses;
}

test('an expired token is renewed once, also with two tabs open', async ({ page, context }) => {
  await registerThrowaway(page, 'refresh');
  const second = await context.newPage();
  await second.goto('/');
  const refreshes = [countRefreshes(page), countRefreshes(second)];

  await spoilAccessToken(page);
  await Promise.all([page.goto('/account/orders'), second.goto('/account/addresses')]);

  await expect(page.getByText('Belum ada pesanan')).toBeVisible();
  await expect(second.getByText('Belum ada alamat tersimpan').first()).toBeVisible();
  expect(refreshes.flat()).toEqual([200]);
});

test('an ended session asks for the password and keeps the form', async ({ page, context }) => {
  await registerThrowaway(page, 'expired');
  await page.goto('/account/profile');
  const name = page.locator('input[name="name"]');
  await expect(name).toHaveValue(/E2E/);
  await name.fill('Nama Baru');

  await context.clearCookies();
  await spoilAccessToken(page);
  // Not `click()`: a background request may notice first, and then the dialog already covers the form.
  await page.getByRole('button', { name: 'Simpan perubahan' }).dispatchEvent('click');

  const dialog = page.getByRole('dialog', { name: 'Sesi Anda telah berakhir' });
  await dialog.getByLabel('Password').fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Masuk kembali' }).click();
  await expect(dialog).toBeHidden();
  await expect(name).toHaveValue('Nama Baru');

  await page.getByRole('button', { name: 'Simpan perubahan' }).click();
  await expect(page.getByText('Profil berhasil diperbarui').first()).toBeVisible();
});

test('a customer sets preferences, downloads their data and deletes the account', async ({
  page,
}) => {
  const email = await registerThrowaway(page, 'privacy');
  await page.goto('/account/privacy');

  const personalization = page.getByRole('switch', { name: 'Personalisasi' });
  await expect(personalization).toBeChecked();
  await personalization.click();
  await page.getByRole('button', { name: 'Simpan perubahan' }).click();
  await expect(page.getByText('Preferensi privasi berhasil disimpan.').first()).toBeVisible();
  await page.reload();
  await expect(personalization).not.toBeChecked();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Unduh Data Saya/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^toko-data-export-\d{4}-\d{2}-\d{2}\.json$/);
  const exported = JSON.parse(await readFile(await file.path(), 'utf8'));
  expect(exported.profile.email).toBe(email);

  await page.getByRole('button', { name: /Hapus Akun/ }).click();
  const confirm = page.getByRole('button', { name: 'Hapus Akun Saya' });
  await expect(confirm).toBeDisabled();
  await page.getByLabel(`Ketik ${email} untuk mengonfirmasi`).fill(email);
  await confirm.click();

  await page.waitForURL('/');
  await expect(page.getByRole('link', { name: 'Masuk' }).first()).toBeVisible();
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(stored).not.toContain('accessToken');
  expect(stored).not.toContain(email);

  await page.goto('/login');
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', PASSWORD);
  await page.getByTestId('login-submit').click();
  await expect(page.locator('main [role="alert"]')).toHaveText('Email atau password salah.');
});
