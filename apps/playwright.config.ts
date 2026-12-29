import { defineConfig, devices } from '@playwright/test';

const port = 3199;

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: '../test-results',
  fullyParallel: true,
  // Only app.spec.ts tests the service worker. Elsewhere it would only copy files.
  use: { baseURL: `http://127.0.0.1:${port}`, serviceWorkers: 'block' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'node --env-file-if-exists=.env --import tsx apps/tests/e2e/server.ts',
    cwd: '..',
    url: `http://127.0.0.1:${port}/api/health/live`,
    // All tests share one address, so together they exceed the normal request limit.
    env: { PORT: String(port), LOG_LEVEL: 'warn', API_RATE_LIMIT: '5000' },
    reuseExistingServer: false,
    // Lets the server close and remove its temporary database.
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
  },
});
