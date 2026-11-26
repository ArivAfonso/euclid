import { defineConfig, devices } from '@playwright/test'

const WEB_PORT = 5174
const webURL = `http://localhost:${WEB_PORT}`

/**
 * Playwright E2E configuration.
 *
 * Two projects, both against the Vite dev server started below:
 *  - `web`    → the renderer in Chromium (`npm run test:e2e`, also run by the
 *               pre-push hook)
 *  - `webkit` → the same specs in WebKit, the engine of the macOS and Linux
 *               apps (`npm run test:e2e:webkit`). An early warning only:
 *               `test:e2e` and the hooks don't run it.
 *
 * The desktop app's smoke test has its own config (playwright.tauri.config.ts),
 * because it runs the built app instead of the dev server.
 */
export default defineConfig({
  testDir: './e2e',
  // The renderer is served by Vite in dev mode — first paint of the editor can
  // be slow while dependencies are being transformed, so keep generous budgets.
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: process.env.CI ? 1 : 2,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report' }]]
    : [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],

  use: {
    baseURL: webURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      name: 'web',
      testDir: './e2e/web',
      use: { ...devices['Desktop Chrome'], baseURL: webURL },
    },
    {
      name: 'webkit',
      testDir: './e2e/web',
      use: { ...devices['Desktop Safari'], baseURL: webURL },
    },
  ],

  webServer: {
    command: 'npm run dev:web',
    cwd: __dirname,
    url: webURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
