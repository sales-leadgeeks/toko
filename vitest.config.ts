import { fileURLToPath } from 'node:url';

import { coverageConfigDefaults, defineConfig } from 'vitest/config';

// Node 25+ enables the experimental Web Storage API by default; its global `localStorage`
// shadows jsdom's implementation and breaks tests that touch storage. The flag exists since
// Node 22, so disable it in the forked test workers there and on any newer major.
const nodeMajor = Number(process.versions.node.split('.')[0]);
const workerExecArgv = nodeMajor >= 22 ? ['--no-experimental-webstorage'] : [];

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    // Unit tests always run against MSW, regardless of what the developer's shell
    // exports. Blank values make the app config fall back to the mock API.
    env: {
      NEXT_PUBLIC_API_URL: '',
      NEXT_PUBLIC_API_MOCKING: '',
    },
    environment: 'jsdom',
    pool: 'forks',
    poolOptions: {
      forks: {
        execArgv: workerExecArgv,
      },
    },
    globals: true,
    // Form tests drive a full dialog in jsdom; with coverage on a busy CI runner that takes longer than
    // the default 5 seconds. The limit only has to catch a test that hangs.
    testTimeout: 20_000,
    hookTimeout: 10_000,
    setupFiles: ['./vitest.setup.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**', '.next/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**'],
      exclude: [
        ...coverageConfigDefaults.exclude,
        'src/**/*.test.{ts,tsx}',
        'src/**/__tests__/**',
        'src/lib/api/generated/**',
        'src/mocks/**',
        'src/app/api/v1/**',
        'src/app/serwist/**',
        'src/app/sw*.ts',
        '**/*.d.ts',
        'src/app/**/loading.tsx',
      ],
      // Ratchet: measured baseline minus 2, floored (2026-12-27: statements/lines 88.43,
      // branches 85.02, functions 83.25). Thresholds only move up; raise them in the PR that lifts
      // coverage by >= 2 points and never lower them without an ADR note (see README).
      thresholds: {
        statements: 86,
        branches: 83,
        functions: 81,
        lines: 86,
      },
    },
  },
});
