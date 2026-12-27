import { expect, test, type Page } from '@playwright/test';

import { MOCK_ADMIN_TOKEN } from '../../src/mocks/fixtures';

const PRODUCT = '/products/macbook-pro-14-m3';

async function openQuestions(page: Page, token?: string) {
  if (token) {
    await page.addInitScript((value) => localStorage.setItem('accessToken', value), token);
  }
  await page.goto(PRODUCT);
  const section = page.locator('#main-content').getByTestId('qa-section');
  await section.scrollIntoViewIfNeeded();
  await expect(section.getByRole('heading', { name: 'Pertanyaan & Jawaban' })).toBeVisible();
  await expect(section.getByTestId('question-item').first()).toBeVisible();
  return section;
}

test.describe('product questions', () => {
  test('a guest reads the answers and is asked to sign in, then to come back', async ({ page }) => {
    const section = await openQuestions(page);

    await expect(section.getByText('Apakah produk ini bergaransi resmi?')).toBeVisible();
    await expect(section.getByText(/garansi resmi berlaku satu tahun/)).toBeVisible();
    await expect(section.getByRole('button', { name: 'Ajukan Pertanyaan' })).toHaveCount(0);

    await section.getByRole('link', { name: 'Masuk' }).click();
    await page.waitForURL((url) => url.pathname === '/login');
    expect(new URL(page.url()).searchParams.get('redirect')).toBe(PRODUCT);
  });

  test('a customer asks a question and sees it in the list', async ({ page }) => {
    const section = await openQuestions(page, 'mock-token');
    const question = 'Apakah produk ini tersedia dalam warna perak?';

    await section.getByRole('button', { name: 'Ajukan Pertanyaan' }).click();
    await section.getByLabel('Pertanyaan Anda').fill('Pendek');
    await section.getByRole('button', { name: 'Ajukan Pertanyaan' }).click();
    await expect(section.getByText('Minimal 10 karakter')).toBeVisible();

    await section.getByLabel('Pertanyaan Anda').fill(question);
    await section.getByRole('button', { name: 'Ajukan Pertanyaan' }).click();
    await expect(section.getByTestId('question-item').filter({ hasText: question })).toContainText(
      'Menunggu jawaban',
    );
  });

  test('a customer marks a question as helpful and takes it back', async ({ page }) => {
    const section = await openQuestions(page, 'mock-token');
    const helpful = section
      .getByTestId('question-item')
      .filter({ hasText: 'Apakah produk ini bergaransi resmi?' })
      .getByRole('button', { name: /Bermanfaat/ });

    await expect(helpful).toContainText('(3)');
    await helpful.click();
    await expect(helpful).toHaveAttribute('aria-pressed', 'true');
    await expect(helpful).toContainText('(4)');
    await helpful.click();
    await expect(helpful).toHaveAttribute('aria-pressed', 'false');
    await expect(helpful).toContainText('(3)');
  });

  test('staff answer an open question', async ({ page }) => {
    const section = await openQuestions(page, MOCK_ADMIN_TOKEN);
    const open = section
      .getByTestId('question-item')
      .filter({ hasText: 'Apakah tersedia warna lain selain yang di foto?' });

    await open.getByRole('button', { name: 'Jawab pertanyaan ini' }).click();
    await open.getByRole('textbox', { name: 'Jawab pertanyaan ini' }).fill('Ya, ada warna hitam.');
    await open.getByRole('button', { name: 'Kirim Jawaban' }).click();
    await expect(open).toContainText('Ya, ada warna hitam.');
    await expect(open).toContainText('Terjawab');
  });
});
