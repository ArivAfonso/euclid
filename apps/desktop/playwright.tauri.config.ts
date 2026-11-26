import { defineConfig } from '@playwright/test'

/**
 * Smoke test for the Tauri desktop app (`npm run test:e2e:tauri`).
 *
 * The test launches the debug build (`tauri build --debug --no-bundle`, which
 * embeds the built frontend just as a release does) and attaches Playwright to
 * its WebView2 over the Chrome DevTools Protocol. Windows only: macOS and Linux
 * webviews have no CDP endpoint.
 *
 * No web server: the app serves its own files from `http://tauri.localhost`.
 */
export default defineConfig({
  testDir: './e2e/tauri',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  // One app at a time: every launch shares the same log file
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report' }]]
    : [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
})
