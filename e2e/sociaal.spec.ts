import type { Page } from '@playwright/test';
import { FakeSupabase } from './fake-supabase.ts';
import { expect, test } from './fixtures.ts';

/**
 * Recensies en inloggen, tegen een build met Supabase ingesteld (https://supabase.test) en een nep-Supabase in de
 * browser. Zo lopen inloggen met Google (PKCE), naam kiezen, delen, intrekken, melden en account verwijderen
 * door de echte app.
 */

/** Inloggen met Google (nep) en een naam kiezen. */
async function login(page: Page, name = 'Proever Piet') {
  await page.goto('#/account');
  await page.getByRole('button', { name: 'Inloggen met Google' }).click();
  await page.getByLabel('Weergavenaam').fill(name);
  await page.getByRole('button', { name: 'Naam opslaan' }).click();
  await expect(page.getByRole('button', { name: 'Mijn profiel' })).toBeVisible();
}

test('recensies lezen kan zonder account, met naam, aantal en wat iemand dronk', async ({ page }) => {
  await new FakeSupabase().seed().install(page);
  await page.goto('#/catalogus/comte');
  const review = page.getByText('Diep nootachtig, met kristallen.');
  await expect(review).toBeVisible();
  await expect(page.getByText('Vin jaune')).toBeVisible();
  await expect(page.getByText('18 maanden oud', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: /Kaasliefhebber.*2 recensies/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Melden' })).toHaveCount(0);

  await page.getByRole('button', { name: /Kaasliefhebber/ }).click();
  await expect(page).toHaveURL(/#\/proever\//);
  await expect(page.getByText('2 recensies · sinds oktober 2026')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Beaufort' })).toBeVisible();
});

test('inloggen met Google, naam kiezen, delen, melden, intrekken en account verwijderen', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'reclame' : undefined));

  // Inloggen: naar Google (nep) en terug met een code; de app wisselt die in met de sleutel uit deze browser.
  await page.goto('#/account');
  await page.getByRole('button', { name: 'Inloggen met Google' }).click();
  await expect(page.getByLabel('Weergavenaam')).toBeVisible();
  expect(fake.verifier, 'PKCE-sleutel meegestuurd').toBeTruthy();
  expect(page.url()).not.toContain('code=');

  await page.getByLabel('Weergavenaam').fill('kaasliefhebber');
  await page.getByRole('button', { name: 'Naam opslaan' }).click();
  await expect(page.getByText('Deze naam is al bezet. Kies een andere.')).toBeVisible();
  await page.getByLabel('Weergavenaam').fill('Proever Piet');
  await page.getByRole('button', { name: 'Naam opslaan' }).click();
  await expect(page.getByRole('button', { name: 'Mijn profiel' })).toBeVisible();

  // Delen: de schakelaar staat de eerste keer uit.
  await page.goto('#/catalogus/comte');
  await page.getByRole('button', { name: 'Beoordeel' }).click();
  const stars = page.getByRole('slider', { name: 'Score' });
  await stars.focus();
  for (let i = 0; i < 8; i++) await stars.press('ArrowRight');
  await page.getByLabel('Erbij gedronken').fill('Chablis 2022');
  await page.getByLabel('Met wie').fill('Anna en Sem');
  const share = page.getByRole('switch', { name: 'Deel met iedereen' });
  await expect(share).toHaveAttribute('aria-checked', 'false');
  await share.click();
  await page.getByRole('button', { name: 'Proefmoment opslaan' }).click();

  await expect.poll(() => [...fake.reviews.values()].find((r) => r.drink === 'Chablis 2022')?.rating).toBe(4);
  const mine = [...fake.reviews.values()].find((r) => r.drink === 'Chablis 2022')!;
  expect(JSON.stringify(mine), 'met wie gaat nooit mee').not.toContain('Anna');

  await page.goto('#/catalogus/comte');
  await expect(page.getByRole('button', { name: /Proever Piet\s*Jij/ })).toBeVisible();

  // Melden kan bij een ander, niet bij jezelf.
  await page.getByRole('button', { name: 'Melden' }).click();
  await expect(page.getByText('Gemeld. Dank je; een beheerder kijkt ernaar.')).toBeVisible();
  expect(fake.reports).toEqual([{ review_id: 'r1', reason: 'reclame' }]);

  // De volgende keer staat delen meteen aan; uitzetten trekt de recensie in.
  await page.getByRole('button', { name: 'Bekijk op je kaasplank' }).click();
  await page.getByText('gedeeld').click();
  await expect(page.getByRole('switch', { name: 'Deel met iedereen' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('switch', { name: 'Deel met iedereen' }).click();
  await page.getByRole('button', { name: 'Opslaan' }).click();
  await expect.poll(() => fake.reviews.has(mine.id)).toBe(false);

  // Account verwijderen: profiel weg, terug naar inloggen; het proefmoment blijft in de app.
  await page.goto('#/account');
  await page.getByRole('button', { name: 'Account en recensies verwijderen' }).click();
  await expect(page.getByRole('button', { name: 'Inloggen met Google' })).toBeVisible();
  expect(fake.profiles.has(fake.me.id)).toBe(false);
  await page.goto('#/');
  await expect(page.getByRole('button', { name: /Mijn plank \(1\)/ })).toBeVisible();
});

test('proevers zoeken en volgen; hun recensies staan dan in de tab Volgend', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);

  // Zonder account: rondkijken mag, volgen vraagt om inloggen.
  await page.goto('#/?tab=volgend');
  await expect(page.getByText('Volg andere kaasliefhebbers')).toBeVisible();
  await expect(page.getByRole('button', { name: /Kaasliefhebber.*2 recensies · 0 volgers/ })).toBeVisible();

  await login(page);
  await page.goto('#/?tab=volgend');
  await expect(page.getByRole('heading', { name: 'Je volgt nog niemand' })).toBeVisible();
  await page.getByRole('button', { name: 'Volgen Kaasliefhebber' }).click();
  expect(fake.follows.map((f) => f.followee)).toEqual(['00000000-0000-4000-8000-00000000000b']);

  // De tijdlijn: recensies van wie je volgt, met de kaas erbij.
  await expect(page.getByText('Diep nootachtig, met kristallen.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Comté' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Je volgt 1 proever' })).toBeVisible();

  // Zoeken op naam.
  await page.getByLabel('Zoek proevers op naam').fill('liefhebber');
  await expect(page.getByRole('button', { name: /^Volgend\W+tik om Kaasliefhebber te ontvolgen/i })).toBeVisible();

  // Het profiel: volgers en de knop; ontvolgen werkt meteen.
  await page.getByRole('button', { name: /Kaasliefhebber.*1 volger/ }).click();
  await expect(page.getByRole('link', { name: '1 volger' })).toBeVisible();
  await page.getByRole('button', { name: /^Volgend\W+tik om Kaasliefhebber te ontvolgen/i }).click();
  await expect(page.getByRole('link', { name: '0 volgers' })).toBeVisible();
  expect(fake.follows).toEqual([]);
});

test('een gedeelde kaas van je plank halen trekt de recensie ook online in', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);
  page.on('dialog', (d) => d.accept());
  await login(page);

  await page.goto('#/catalogus/beaufort');
  await page.getByRole('button', { name: 'Beoordeel' }).click();
  const stars = page.getByRole('slider', { name: 'Score' });
  await stars.focus();
  for (let i = 0; i < 6; i++) await stars.press('ArrowRight');
  await page.getByRole('switch', { name: 'Deel met iedereen' }).click();
  await page.getByRole('button', { name: 'Proefmoment opslaan' }).click();
  await expect.poll(() => [...fake.reviews.values()].filter((r) => r.user_id === fake.me.id).length).toBe(1);

  await page.goto('#/catalogus/beaufort');
  await page.getByRole('button', { name: 'Bekijk op je kaasplank' }).click();
  await page.getByRole('button', { name: 'Van je plank halen' }).click();
  await expect(page.getByText('Je kaasplank is nog leeg')).toBeVisible();
  await expect.poll(() => [...fake.reviews.values()].filter((r) => r.user_id === fake.me.id).length).toBe(0);
});
