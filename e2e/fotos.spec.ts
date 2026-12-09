import { expect, test } from './fixtures.ts';

test('een catalogusfoto die Wikimedia naar een andere server doorstuurt, botst niet met de beveiliging', async ({ page }) => {
  // Commons stuurt Special:FilePath door naar een miniatuurserver (nu thumb.wikimedia.org). De
  // Content-Security-Policy moet dat toestaan, anders blijven alle catalogusfoto's leeg. De fixture faalt bij
  // elke overtreding; hier zorgen we dat de doorverwijzing echt gebeurt. (Het doorverwezen verzoek zelf kan
  // Playwright niet onderscheppen; zonder internet mislukt het gewoon, en dat is hier niet erg.)
  const redirected = page.context().waitForEvent('request', (r) => r.url().startsWith('https://thumb.wikimedia.org/'));
  await page.context().route('https://commons.wikimedia.org/wiki/Special:FilePath/**', (route) =>
    route.fulfill({ status: 302, headers: { location: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a-point-test.png' } }),
  );
  await page.goto('#/catalogus/comte');
  await expect(page.locator('img[src*="Special:FilePath"]').first()).toBeAttached();
  await redirected;
  await page.waitForTimeout(500);
});
