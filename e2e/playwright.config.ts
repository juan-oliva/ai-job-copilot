import { defineConfig, devices } from '@playwright/test';

// Not the ports or database of `npm run dev`, so both can run at once.
const API_PORT = '3100';
const WEB_PORT = '5174';
const localURL = `http://localhost:${WEB_PORT}`;
const liveURL = process.env.BASE_URL;

export default defineConfig({
  testDir: '.',
  ...(!liveURL && { globalSetup: './seed.ts' }),
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  // The live API may need about a minute to wake up.
  ...(liveURL && { timeout: 150_000, expect: { timeout: 130_000 } }),
  use: { baseURL: liveURL ?? localURL, trace: 'on-first-retry' },
  projects: [{ name: 'chromium', use: devices['Desktop Chrome'] }],
  webServer: liveURL
    ? []
    : [
        {
          command: 'node dist/db/cli.js reset migrate && exec node dist/main.js',
          cwd: '../apps/api',
          env: {
            DATABASE_URL: 'postgresql://app:app@localhost:5432/app_e2e',
            REDIS_URL: 'redis://localhost:6379/2',
            PORT: API_PORT,
            VOYAGE_API_KEY: 'fake',
            ANTHROPIC_API_KEY: 'fake',
            // Nothing listens here, so browser tests can't reach the real Claude.
            ANTHROPIC_BASE_URL: 'http://localhost:1',
            // The fake server in seed.ts.
            VOYAGE_URL: 'http://localhost:3101',
          },
          url: `http://localhost:${API_PORT}/api/health`,
        },
        {
          command: `npx vite --port ${WEB_PORT}`,
          cwd: '../apps/web',
          env: { API_URL: `http://localhost:${API_PORT}` },
          url: localURL,
        },
      ],
});
