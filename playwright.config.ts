import { defineConfig, devices } from '@playwright/test'

const PORT = 4173
const CI = !!process.env.CI

/**
 * End-to-end tests of the built package in real browsers. `pnpm test:e2e`
 * builds the package and the test page, then runs every project below.
 */
export default defineConfig({
  testDir: './e2e/tests',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  expect: { timeout: 3_000 },
  timeout: 20_000,
  use: {
    baseURL: `http://localhost:${PORT}/react-19/`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'], testIgnore: /phone/ },
    { name: 'firefox', use: devices['Desktop Firefox'], testIgnore: /phone/ },
    { name: 'webkit', use: devices['Desktop Safari'], testIgnore: /phone/ },
    {
      name: 'react-18',
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${PORT}/react-18/` },
      testIgnore: /phone/,
    },
    { name: 'android', use: devices['Pixel 7'], testMatch: /phone/ },
    { name: 'iphone', use: devices['iPhone 15'], testMatch: /phone/ },
  ],
  webServer: {
    command: `pnpm exec vite preview --config e2e/harness/vite.config.mts --outDir dist --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/react-19/`,
    reuseExistingServer: !CI,
  },
})
