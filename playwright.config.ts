import { defineConfig, devices } from '@playwright/test';

/** Machines without a graphics card draw the large pictures slowly. */
const slow = Boolean(process.env.CI);
const port = 5431;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: slow,
  // The second try only tells a shaky test from a broken one: neither counts as passed.
  retries: slow ? 1 : 0,
  failOnFlakyTests: slow,
  workers: 2,
  timeout: slow ? 90_000 : 45_000,
  expect: { timeout: slow ? 20_000 : 8_000 },
  reporter: slow ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}/nodus/`,
    locale: 'en-GB',
    timezoneId: 'Europe/London',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: `npx vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/nodus/`,
    reuseExistingServer: false,
  },
});
