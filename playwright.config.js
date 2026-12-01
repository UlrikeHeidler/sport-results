import { defineConfig } from '@playwright/test';

// Browser smoke tests. They run against the Vite dev server with ESPN and OpenLigaDB stubbed in
// the browser (see e2e/fixtures.js), so they are deterministic and never touch the real APIs.
//   npm run test:e2e
const PORT = 5173;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}/sport-results/`,
    viewport: { width: 1400, height: 900 },
    // OpenLigaDB matches are bucketed by calendar day in the browser's time zone.
    timezoneId: 'Europe/Berlin', // keep in sync with TEST_TIME_ZONE in e2e/fixtures.js
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/sport-results/`,
    // Reuse a dev server you already have running.
    reuseExistingServer: true,
    // vite.config.js asks Vite to open a browser tab; skip that here.
    env: { BROWSER: 'none' },
    timeout: 60_000,
  },
});
