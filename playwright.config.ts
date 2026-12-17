import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests (§15): 360×800 mobile viewport, RTL, a full run, share output, IME.
 * Starts the in-memory e2e API (no DB) and a production build of the web app on spare ports.
 * Locally, PW_CHANNEL=msedge (or chrome) uses an installed browser instead of a download.
 */
const API_PORT = 4100;
const WEB_PORT = 3100;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 120_000,
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    ...devices['Pixel 5'],
    viewport: { width: 360, height: 800 },
    locale: 'ar',
    channel: process.env.PW_CHANNEL || undefined,
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'pnpm --filter @anqa/api e2e-server',
      url: `http://localhost:${API_PORT}/api/health`,
      env: { API_PORT: String(API_PORT), NODE_ENV: 'test' },
      reuseExistingServer: false,
    },
    {
      command: `pnpm --filter @anqa/web build && pnpm --filter @anqa/web exec next start -p ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}`,
      env: {
        API_URL: `http://localhost:${API_PORT}`,
        NEXT_DIST_DIR: '.next-e2e',
        // /sky-preview for the zone visual checks (never set in production).
        SKY_PREVIEW: '1',
        PUBLIC_BASE_URL: `http://localhost:${WEB_PORT}`,
        TURNSTILE_SITE_KEY: '',
        UMAMI_WEBSITE_ID: '',
        SENTRY_DSN_WEB: '',
      },
      timeout: 240_000,
      reuseExistingServer: false,
    },
  ],
});
