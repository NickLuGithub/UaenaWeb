import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir: './tests', testMatch: '**/*.spec.ts', workers: 1,
  reporter: 'list',
  use: { baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:8080', screenshot: 'only-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', testMatch: ['**/typography.spec.ts','**/wallet.spec.ts'], use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testMatch: ['**/typography.spec.ts','**/wallet.spec.ts'], use: { ...devices['Desktop Safari'] } },
  ],
})
