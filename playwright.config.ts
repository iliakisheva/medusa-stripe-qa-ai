import { defineConfig, devices } from '@playwright/test';
import 'dotenv/config';

const isCI = !!process.env.CI;

export default defineConfig({
  globalSetup: require.resolve('./src/setup/global-setup'),
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  timeout: 60_000,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    // Machine-readable output that the AI failure-triage step reads in CI
    ['json', { outputFile: 'test-results/results.json' }],
  ],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'api',
      testDir: './tests/api',
      use: { baseURL: process.env.MEDUSA_BACKEND_URL ?? 'http://localhost:9000' },
    },
    {
      name: 'e2e',
      testDir: './tests/e2e',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: process.env.STOREFRONT_URL ?? 'http://localhost:8000',
      },
    },
  ],
});
