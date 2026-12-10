import { expect, test } from './fixtures.ts';

test('taalknop: de app in het Engels, namen van kazen blijven zoals ze zijn, en weer terug', async ({ page }) => {
  await page.goto('./#/');
  await expect(page.getByRole('link', { name: 'Ontdekken' })).toBeVisible();

  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('link', { name: 'Discover' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByPlaceholder(/Search .* cheeses or by maker/)).toBeVisible();

  // Een kaaspagina: Engelse kopjes en het land in het Engels, de naam van de kaas niet vertaald.
  await page.goto('./#/catalogus/comte');
  await expect(page.getByRole('heading', { name: 'Comté' })).toBeVisible();
  await expect(page.getByText('France', { exact: false }).first()).toBeVisible();

  // Blijft Engels na opnieuw openen; onder Profile terug naar het Nederlands.
  await page.goto('./#/profiel');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Language' })).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Nederlands' }).click();
  await expect(page.getByRole('heading', { name: 'Taal' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
});
