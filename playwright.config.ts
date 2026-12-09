import { defineConfig, devices } from '@playwright/test';

/**
 * Schermtests van de kernflows tegen de productiebuild (met service worker en Content-Security-Policy).
 * Lokaal: `npm run test:e2e` bouwt eerst. In CI staat de build al klaar.
 */
const CI = !!process.env.CI;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['github'], ['list']] : 'list',
  use: { baseURL: 'http://localhost:4173/', locale: 'nl-NL', timezoneId: 'Europe/Amsterdam', trace: 'off' },
  projects: [
    { name: 'mobiel', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: CI ? 'npx vite preview --port 4173 --strictPort' : 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    reuseExistingServer: !CI,
    timeout: 120_000,
  },
});
