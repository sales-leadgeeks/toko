import { defineConfig, devices } from '@playwright/test';

// Visual regression, run via `pnpm e2e:visual`: screenshots of key pages against a mock production
// build. Fonts and rendering differ between machines, so the baselines are never committed: take
// them on the base commit with `pnpm e2e:visual --update-snapshots`, then compare on the same
// machine. CI does the same with the latest `main` (.github/workflows/visual.yml).
const PORT = Number(process.env.PORT ?? 3005);
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env.CI,
  testMatch: '**/visual.spec.ts',
  snapshotPathTemplate: '.visual-baseline/{projectName}/{arg}{ext}',
  timeout: 60_000,
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.005, animations: 'disabled' } },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  reporter: [['line'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    serviceWorkers: 'block',
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 5'], deviceScaleFactor: 1 } },
  ],
  webServer: {
    command: 'pnpm build:mock && pnpm start:mock',
    url: BASE_URL,
    timeout: 600_000,
    reuseExistingServer: !process.env.CI,
    env: { PORT: String(PORT) },
  },
});
