import { expect, test } from '@playwright/test';

for (const [name, stored, system, expected] of [
  ['the saved dark theme', 'dark', 'light', 'dark'],
  ['the saved light theme', 'light', 'dark', 'light'],
  ['the system theme without a saved one', null, 'dark', 'dark'],
] as const) {
  test(`${name} is set before the page is painted`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: system });
    await page.addInitScript((theme) => {
      if (theme) localStorage.setItem('theme', theme);
      // Runs once <body> exists, long before React.
      new MutationObserver((_, observer) => {
        if (!document.querySelector('body > script + *')) return;
        document.documentElement.dataset.earlyTheme = document.documentElement.className;
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true });
    }, stored);
    await page.goto('/privacy');
    await expect(page.locator('html')).toHaveAttribute('data-early-theme', expected);
    await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${expected}\\b`));
  });
}
