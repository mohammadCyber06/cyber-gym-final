import { defineConfig } from '@playwright/test';

/** Runs against the local production build, or a deployed site when BASE_URL is set. */
export default defineConfig({
  testDir: 'tests/e2e',
  // one worker: the server-side test date is shared by everyone
  workers: 1,
  fullyParallel: false,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  outputDir: 'test-results/playwright',
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e.json' }]],
  globalSetup: './tests/e2e/global-setup.ts',
  globalTeardown: './tests/e2e/global-teardown.ts',
  // traces and video stay off: they would record credentials
  use: { baseURL: process.env.BASE_URL ?? 'http://localhost:4173', trace: 'off', video: 'off', screenshot: 'off' },
  webServer: process.env.BASE_URL
    ? undefined
    : { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: true },
});
