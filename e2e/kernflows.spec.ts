import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures.ts';

test('kaas toevoegen, proeven en terugzien op de kaasplank', async ({ page }) => {
  await page.goto('./#/nieuw');
  await expect(page.getByRole('heading', { name: 'Kaas toevoegen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Opslaan' })).toBeDisabled();

  await page.getByPlaceholder('Welke kaas?').fill('Proefkaas van de test');
  await page.getByPlaceholder('bv. Marcel Petite, Kaasboerderij Captein').fill('Kaasmakerij Test');
  await page.getByRole('button', { name: 'Opslaan' }).click();

  // Na opslaan sta je op de kaaspagina.
  await expect(page.getByRole('heading', { name: 'Proefkaas van de test' })).toBeVisible();
  await expect(page.getByText('Nog niet geproefd')).toBeVisible();

  await page.getByRole('button', { name: 'Proef', exact: true }).click();
  const stars = page.getByRole('slider', { name: 'Score' });
  await stars.focus();
  for (let i = 0; i < 8; i++) await stars.press('ArrowRight');
  await expect(stars).toHaveAttribute('aria-valuenow', '4');
  await page.getByRole('button', { name: 'Proefmoment opslaan' }).click();

  await expect(page.getByText('1 proefmoment')).toBeVisible();
  await expect(page.getByLabel('4,0 van 5 sterren').first()).toBeVisible();

  // En op de kaasplank.
  await page.goto('./#/');
  await expect(page.getByRole('button', { name: 'Mijn plank (1)' })).toBeVisible();
  await expect(page.getByText('Proefkaas van de test').first()).toBeVisible();
});

test('back-up exporteren en in een lege app terugzetten', async ({ page, browser }) => {
  await page.goto('./#/nieuw');
  await page.getByPlaceholder('Welke kaas?').fill('Back-upkaas');
  await page.getByRole('button', { name: 'Opslaan' }).click();
  await expect(page.getByRole('heading', { name: 'Back-upkaas' })).toBeVisible();

  await page.goto('./#/instellingen');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Exporteer alles/ }).click();
  const file = await (await download).path();
  const backup = JSON.parse(await readFile(file, 'utf8'));
  expect(backup.app).toBe('a-point');
  expect(backup.tables.cheeses.map((c: { name: string }) => c.name)).toContain('Back-upkaas');

  // Een nieuwe, lege browser: importeren zet de kaas terug.
  const fresh = await browser.newContext();
  const other = await fresh.newPage();
  await other.goto('./#/instellingen');
  await other.locator('input[type=file]').setInputFiles(file);
  await expect(other.getByText(/Klaar: \d+ toegevoegd/)).toBeVisible();
  await other.goto('./#/');
  await expect(other.getByText('Back-upkaas').first()).toBeVisible();
  await fresh.close();
});

test('over, bronnen en privacy zijn te vinden vanuit Instellingen', async ({ page }) => {
  await page.goto('./#/instellingen');
  await page.getByRole('link', { name: /Over à point/ }).click();
  await expect(page.getByRole('heading', { name: 'Over à point' })).toBeVisible();
  await expect(page.getByText(/Versie \d+\.\d+\.\d+/).first()).toBeVisible();

  await page.getByRole('link', { name: /Bronnen en licenties/ }).click();
  await expect(page.getByText(/Open Database License/)).toBeVisible();
  await page.goBack();
  await page.getByRole('link', { name: /Privacy/ }).click();
  await expect(page.getByText(/geen account, geen cookies/)).toBeVisible();
});

test('een nieuwe gebruiker krijgt geen melding "wat is nieuw"', async ({ page }) => {
  await page.goto('./#/');
  await expect(page.getByRole('heading', { name: 'Kaasplank' })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByRole('dialog', { name: /Nieuw in à point/ })).toHaveCount(0);
});

test('wie al kazen had, ziet na de update wat er nieuw is', async ({ page }) => {
  await page.goto('./#/nieuw');
  await page.getByPlaceholder('Welke kaas?').fill('Oude kaas');
  await page.getByRole('button', { name: 'Opslaan' }).click();
  await expect(page.getByRole('heading', { name: 'Oude kaas' })).toBeVisible();
  // Doen alsof deze gebruiker van vóór de melding is.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('a-point');
        open.onsuccess = () => {
          const tx = open.result.transaction('settings', 'readwrite');
          tx.objectStore('settings').delete('lastSeenVersion');
          tx.oncomplete = () => (open.result.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.reload();
  const dialog = page.getByRole('dialog', { name: /Nieuw in à point/ });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Fijn' }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(500);
  await expect(dialog).toHaveCount(0);
});
