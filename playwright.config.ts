import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir: './tests', testMatch: '**/*.spec.ts', workers: 1,
  reporter: 'list', use: { ...devices['Desktop Chrome'], baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:8080', screenshot: 'only-on-failure' },
})
