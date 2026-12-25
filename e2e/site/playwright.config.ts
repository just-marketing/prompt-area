import { defineConfig, devices } from '@playwright/test'

const PORT = 4174
const CI = !!process.env.CI

/** Checks the production build of the website. Run `pnpm build` first. */
export default defineConfig({
  testDir: '.',
  outputDir: '../../test-results/site',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI
    ? [['github'], ['html', { open: 'never', outputFolder: '../../playwright-report' }]]
    : [['list']],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'on-first-retry' },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['iPhone 15'] },
  ],
  webServer: {
    command: `pnpm start --port ${PORT}`,
    cwd: '../..',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !CI,
  },
})
