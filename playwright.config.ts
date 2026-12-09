import { defineConfig, devices } from '@playwright/test';

/**
 * Schermtests van de kernflows tegen de productiebuild (met service worker en Content-Security-Policy).
 * Lokaal: `npm run test:e2e` bouwt eerst. In CI staat de build al klaar.
 * Recensies en inloggen (sociaal.spec.ts) draaien tegen een tweede build waarin Supabase is ingesteld op een
 * nepadres; de test speelt zelf Supabase (e2e/fake-supabase.ts).
 */
const CI = !!process.env.CI;
const SOCIAAL = 'http://localhost:4174/';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['github'], ['list']] : 'list',
  use: { baseURL: 'http://localhost:4173/', locale: 'nl-NL', timezoneId: 'Europe/Amsterdam', trace: 'off' },
  projects: [
    { name: 'mobiel', testIgnore: /sociaal/, use: { ...devices['Pixel 7'] } },
    { name: 'desktop', testIgnore: /sociaal/, use: { ...devices['Desktop Chrome'] } },
    { name: 'sociaal', testMatch: /sociaal/, use: { ...devices['Pixel 7'], baseURL: SOCIAAL } },
  ],
  webServer: [
    {
      command: CI ? 'npx vite preview --port 4173 --strictPort' : 'npm run build && npx vite preview --port 4173 --strictPort',
      url: 'http://localhost:4173/',
      reuseExistingServer: !CI,
      timeout: 120_000,
    },
    {
      command: 'npx vite build --outDir dist-sociaal && npx vite preview --outDir dist-sociaal --port 4174 --strictPort --bypass-lock',
      env: { VITE_SUPABASE_URL: 'https://supabase.test', VITE_SUPABASE_ANON_KEY: 'sb_publishable_test' },
      url: SOCIAAL,
      reuseExistingServer: !CI,
      timeout: 180_000,
    },
  ],
});
