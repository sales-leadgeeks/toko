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

test('a failing API is not a sign-out: the page waits for a retry', async ({ page }) => {
  await registerThrowaway(page, 'unknown');
  let isDown = true;
  await page.route('**/api/v1/auth/me', (route) =>
    isDown ? route.fulfill({ status: 503, json: { error: { code: 'X' } } }) : route.fallback(),
  );

  await page.goto('/account/orders?page=1');
  await expect(page.getByText('Akun Anda belum bisa dimuat')).toBeVisible();
  await expect(page).toHaveURL(/\/account\/orders\?page=1$/);

  isDown = false;
  await page.getByRole('button', { name: 'Coba lagi' }).click();
  await expect(page.getByText('Belum ada pesanan')).toBeVisible();
});

test('a lost connection during start-up repairs itself', async ({ page }) => {
  await registerThrowaway(page, 'offline');
  await page.route('**/api/v1/auth/me', (route) => route.abort());
  await page.goto('/account/orders');
  await expect(page.getByText('Akun Anda belum bisa dimuat')).toBeVisible();

  await page.unroute('**/api/v1/auth/me');
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByText('Belum ada pesanan')).toBeVisible();
});

test('an expired tab belongs to whoever signs in next, and shows nothing of the first user', async ({
  page,
  context,
  browser,
}) => {
  const other = await browser.newPage();
  const otherEmail = await registerThrowaway(other, 'second');
  await other.close();

  await registerThrowaway(page, 'first');
  await page.goto('/account/profile');
  const name = page.locator('input[name="name"]');
  await expect(name).toHaveValue('E2E first');
  await context.clearCookies();
  await spoilAccessToken(page);
  await page.getByRole('button', { name: 'Simpan perubahan' }).dispatchEvent('click');
  await expect(page.getByRole('dialog', { name: 'Sesi Anda telah berakhir' })).toBeVisible();

  const second = await context.newPage();
  await second.goto('/login');
  await second.fill('input[name="email"]', otherEmail);
  await second.fill('input[name="password"]', PASSWORD);
  await second.getByTestId('login-submit').click();
  await second.waitForURL('/');

  await expect(name).toHaveValue('E2E second');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('signing out everywhere removes the notifications of every device', async ({ page }) => {
  await registerThrowaway(page, 'everywhere');
  await page.goto('/account/profile');
  const calls: string[] = [];
  page.on('response', (response) => {
    const { pathname, search } = new URL(response.url());
    if (
      /logout\/all|push\/subscription/.test(pathname) &&
      response.request().method() !== 'OPTIONS'
    )
      calls.push(`${response.request().method()} ${pathname}${search} ${response.status()}`);
  });
  const signOut = { name: 'Keluar dari semua perangkat' };
  await page.getByRole('button', signOut).click();
  await page.getByRole('dialog').getByRole('button', signOut).click();

  await page.waitForURL('/login');
  expect(calls).toEqual([
    'POST /api/v1/auth/logout/all 204',
    'DELETE /api/v1/push/subscription 200',
  ]);
});

test('an account preference counts in every open tab', async ({ page, context }) => {
  await registerThrowaway(page, 'tabs');
  await page.goto('/account/privacy');
  const second = await context.newPage();
  await second.goto('/');
  await second.evaluate(() => {
    (window as { changes?: string[] }).changes = [];
    addEventListener('storage', ({ key, newValue }) => {
      if (key === 'toko:account-consent' && newValue)
        (window as { changes?: string[] }).changes!.push(newValue);
    });
  });
  await page.getByRole('switch', { name: 'Analitik' }).click();
  await page.getByRole('button', { name: 'Simpan perubahan' }).click();
  await expect
    .poll(() => second.evaluate(() => (window as { changes?: string[] }).changes))
    .toEqual(['{"analytics":false,"personalization":true}']);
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
