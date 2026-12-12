// Playwright front end, security and accessibility tests.
// Usage: npm run test:e2e
const { defineConfig, devices } = require('@playwright/test');
const path = require('path');

const PORT = process.env.E2E_PORT || '3200';

module.exports = defineConfig({
  testDir: './tests/e2e',
  // Tests share one database, so run them one at a time in a fixed order.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'node scripts/test-server.js',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    env: { PORT, DB_PATH: path.join(__dirname, 'data', 'e2e-test.db') },
  },
});
