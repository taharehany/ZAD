import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://localhost:4173'
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  workers: 2,
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.ZAD_CHROME },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'node node_modules/vite/bin/vite.js --configLoader native --host localhost --port 4173 --strictPort',
    url: baseURL,
    env: { VITE_MODE: 'demo' },
    reuseExistingServer: false,
  },
})
