import { expect, test } from './fixtures.ts';

// Zonder service worker, zodat het weggevallen schermbestand echt niet te laden is.
test.use({ serviceWorkers: 'block' });

test('een scherm dat niet laadt geeft een foutscherm met uitweg, geen wit scherm', async ({ page }) => {
  await page.route(/\/assets\/Stats-[^/]+\.js$/, (route) => route.abort());
  await page.goto('./#/');
  await expect(page.getByRole('heading', { name: 'Ontdekken' })).toBeVisible();

  await page.goto('./#/statistiek');
  // De eerste keer herlaadt de app zichzelf (een update kan het oude bestand hebben weggehaald); daarna het foutscherm.
  const alert = page.getByRole('alert');
  await expect(alert).toBeVisible({ timeout: 15_000 });
  await expect(alert.getByRole('heading', { name: 'Er ging iets mis' })).toBeVisible();
  await expect(alert.getByRole('button', { name: 'Opnieuw laden' })).toBeVisible();

  // Terug naar Ontdekken werkt gewoon.
  await alert.getByRole('button', { name: 'Naar Ontdekken' }).click();
  await expect(page.getByRole('heading', { name: 'Ontdekken' })).toBeVisible();
});
