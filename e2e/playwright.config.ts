import { defineConfig } from '@playwright/test'

// Separate ports, database and Redis DB so these tests never touch (or collide with) your dev servers.
const API_PORT = 4100
const WEB_PORT = 5273
const BASE_URL = `http://localhost:${WEB_PORT}`
const E2E_DB = process.env.E2E_POSTGRES_DB ?? 'finance_tracker_e2e'

export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',
  // One worker: the tests share one database and the API rate-limits sign-ups per minute.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      // Apply migrations to the test database, then start the real API.
      command: 'npm run migration:run && npm run start',
      cwd: '../backend',
      url: `http://localhost:${API_PORT}/health`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        ...(process.env as Record<string, string>),
        NODE_ENV: 'test',
        PORT: String(API_PORT),
        POSTGRES_DB: E2E_DB,
        REDIS_DB: '1',
        CORS_ORIGIN: BASE_URL,
        UPLOAD_DIR: './uploads-e2e',
        DEMO_ENABLED: 'true',
      },
    },
    {
      command: `npm run dev -- --port ${WEB_PORT} --strictPort --bypass-lock`,
      cwd: '../frontend',
      url: BASE_URL,
      timeout: 60_000,
      reuseExistingServer: false,
      env: { ...(process.env as Record<string, string>), VITE_API_URL: `http://localhost:${API_PORT}` },
    },
  ],
})
