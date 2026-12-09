import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { FakeSupabase } from './fake-supabase.ts';
import { expect, test } from './fixtures.ts';

/**
 * Recensies en inloggen, tegen een build met Supabase ingesteld (https://supabase.test) en een nep-Supabase in de
 * browser. Zo lopen inloggen met Google (PKCE), naam kiezen, delen, intrekken, melden en account verwijderen
 * door de echte app.
 */

/** Inloggen met Google (nep) en een naam kiezen. */
async function login(page: Page, name = 'Proever Piet', { listed = true } = {}) {
  await page.goto('#/account');
  await page.getByRole('button', { name: 'Inloggen met Google' }).click();
  await page.getByLabel('Weergavenaam').fill(name);
  if (!listed) await page.getByRole('switch', { name: 'Zichtbaar in de lijst met proevers' }).click();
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
  await page.getByRole('button', { name: 'Account verwijderen' }).click();
  await expect(page.getByRole('button', { name: 'Inloggen met Google' })).toBeVisible();
  expect(fake.profiles.has(fake.me.id)).toBe(false);
  await page.goto('#/');
  await expect(page.getByRole('button', { name: /Mijn plank \(1\)/ })).toBeVisible();
});

test('Proevers staat in de tabbalk; volgen, en hun recensies staan dan onder Volgend', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);

  // Zonder account: rondkijken mag, volgen vraagt om inloggen. Proevers staat op de plek van Kaasboeren in de tabbalk.
  await page.goto('#/');
  await page.getByRole('link', { name: 'Proevers' }).click();
  await expect(page).toHaveURL(/#\/proevers$/);
  await expect(page.getByText('Volg andere kaasliefhebbers')).toBeVisible();
  await expect(page.getByRole('button', { name: /Kaasliefhebber.*2 recensies · 0 volgers/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Kaasboeren' })).toHaveCount(0);

  // Oude links naar de tab Volgend op de kaasplank komen hier uit.
  await login(page);
  await page.goto('#/?tab=volgend');
  await expect(page).toHaveURL(/#\/proevers\?tab=volgend$/);
  await expect(page.getByRole('heading', { name: 'Je volgt nog niemand' })).toBeVisible();
  await page.getByRole('button', { name: 'Volgen Kaasliefhebber' }).click();
  expect(fake.follows.map((f) => f.followee)).toEqual(['00000000-0000-4000-8000-00000000000b']);

  // De tijdlijn: recensies van wie je volgt, met de kaas erbij.
  await expect(page.getByText('Diep nootachtig, met kristallen.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Comté' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Je volgt 1 proever' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Volgend (1)' })).toBeVisible();

  // Wie iemand volgt, komt voortaan meteen op Volgend uit.
  await page.goto('#/proevers');
  await expect(page.getByText('Diep nootachtig, met kristallen.')).toBeVisible();

  // Zoeken op naam, bij Alle proevers.
  await page.getByRole('button', { name: 'Alle proevers', exact: true }).click();
  await page.getByLabel('Zoek proevers op naam').fill('liefhebber');
  await expect(page.getByRole('button', { name: /^Volgend\W+tik om Kaasliefhebber te ontvolgen/i })).toBeVisible();

  // Het profiel: volgers en de knop; ontvolgen werkt meteen.
  await page.getByRole('button', { name: /Kaasliefhebber.*1 volger/ }).click();
  await expect(page.getByRole('link', { name: '1 volger' })).toBeVisible();
  await page.getByRole('button', { name: /^Volgend\W+tik om Kaasliefhebber te ontvolgen/i }).click();
  await expect(page.getByRole('link', { name: '0 volgers' })).toBeVisible();
  expect(fake.follows).toEqual([]);
});

test('alle proevers in een lijst, ook wie nog niets deelde; wie niet zichtbaar wil zijn, staat er niet in', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);
  await login(page);

  // Onder Volgend: een voorproefje van de lijst, en door naar alle proevers.
  await page.goto('#/proevers?tab=volgend');
  await expect(page.getByRole('heading', { name: 'Proevers om te volgen' })).toBeVisible();
  await page.getByRole('button', { name: 'Alle proevers bekijken' }).click();
  await expect(page).toHaveURL(/#\/proevers\?tab=alle$/);
  await expect(page.getByRole('button', { name: /Kaasliefhebber.*2 recensies/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Nieuwe Proever.*0 recensies/ })).toBeVisible();
  await expect(page.getByText('Stille Genieter')).toHaveCount(0);
  await expect(page.getByText('Proever Piet')).toHaveCount(0);

  await page.getByRole('button', { name: 'Volgen Nieuwe Proever' }).click();
  await expect.poll(() => fake.follows.map((f) => f.followee)).toEqual(['00000000-0000-4000-8000-00000000000c']);

  // Je eigen profiel staat rechtsboven.
  await page.getByRole('button', { name: 'Mijn profiel' }).click();
  await expect(page).toHaveURL(new RegExp(`#/proever/${fake.me.id}$`));

  // Zelf onzichtbaar worden en weer zichtbaar.
  await page.goto('#/account');
  const listed = page.getByRole('switch', { name: 'Zichtbaar in de lijst met proevers' });
  await expect(listed).toHaveAttribute('aria-checked', 'true');
  await listed.click();
  await expect(listed).toHaveAttribute('aria-checked', 'false');
  expect(fake.profiles.get(fake.me.id)?.listed).toBe(false);
  await page.goto('#/proevers?tab=alle');
  await expect(page.getByText('Jij staat zelf niet in deze lijst.')).toBeVisible();
});

test('kaasboeren staan als tab op de kaasplank', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);
  await page.goto('#/');
  await page.getByRole('button', { name: 'Kaasboeren' }).click();
  await expect(page).toHaveURL(/#\/\?tab=kaasboeren$/);
  await expect(page.getByRole('heading', { name: 'Waar jij koopt' })).toBeVisible();
  await expect(page.getByLabel(/Zoek in \d+ kaasboeren/)).toBeVisible();
});

test('bij het kiezen van een naam kun je meteen kiezen om niet in de lijst te staan', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);
  await login(page, 'Stille Piet', { listed: false });
  expect(fake.profiles.get(fake.me.id)).toMatchObject({ name: 'Stille Piet', listed: false });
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

test('een onbekende kaasmaker stel je voor; die gaat naar de beheerder en staat niet meteen op je kaas', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);
  await login(page);

  await page.goto('#/nieuw');
  await page.getByPlaceholder('Welke kaas?').fill('Boerenkaas van Henk');
  await page.getByRole('textbox', { name: 'Huis: maker of affineur' }).fill('Boer Henk');
  await page.getByRole('button', { name: 'Stel “Boer Henk” voor' }).click();
  await page.getByLabel('Plaats').fill('Stolwijk');
  await page.getByLabel('Toelichting voor de beheerder (optioneel)').fill('Kaas van de markt');
  await page.getByRole('button', { name: 'Voorstel versturen' }).click();
  await expect(page.getByText('Bedankt! Je voorstel ligt bij de beheerder.')).toBeVisible();
  expect(fake.contributions).toMatchObject([{ kind: 'maker', target: null, data: { name: 'Boer Henk', place: 'Stolwijk' }, note: 'Kaas van de markt' }]);

  await page.getByRole('button', { name: 'Alleen opslaan' }).click();
  await expect(page.getByRole('heading', { name: 'Boerenkaas van Henk' })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ Huis toevoegen' })).toBeVisible();

  await page.goto('#/account');
  await expect(page.getByRole('button', { name: 'Mijn voorstellen (1)' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Voorstellen nakijken/ })).toHaveCount(0);
});

test('beheerders zien in hun account wat er na te kijken is', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  fake.admin = true;
  await fake.install(page);
  await login(page);
  await page.getByRole('button', { name: 'Voorstellen nakijken' }).click();
  await expect(page).toHaveURL(/#\/beheer$/);
});

test('je kaasplank staat in je account: met foto terug op een tweede apparaat, en wissen bij uitloggen', async ({ page, browser }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);

  // Als gast een kaas met foto op de plank: die komt bij je account zodra je inlogt.
  await page.goto('#/nieuw');
  await page.getByPlaceholder('Welke kaas?').fill('Gastkaas');
  await page.locator('input[type=file]:not([capture])').setInputFiles({ name: 'kaas.png', mimeType: 'image/png', buffer: readFileSync('public/icon-192.png') });
  await expect(page.getByRole('button', { name: 'Foto weghalen' })).toBeVisible();
  await page.getByRole('button', { name: 'Alleen opslaan' }).click();
  await expect(page.getByRole('heading', { name: 'Gastkaas' })).toBeVisible();
  await login(page);
  await expect(page.getByText('Bewaard in je account')).toBeVisible();
  await expect.poll(() => [...fake.userRows.values()].some((r) => r.tbl === 'cheeses' && r.data.name === 'Gastkaas')).toBe(true);
  await expect.poll(() => fake.files.size).toBe(1);

  // Een tweede apparaat met hetzelfde account: alles komt terug, ook de foto.
  const other = await browser.newContext();
  await other.route(/wikimedia\.org|wikipedia\.org/, (route) => route.abort());
  const second = await other.newPage();
  await fake.install(second);
  await second.goto('#/account');
  await second.getByRole('button', { name: 'Inloggen met Google' }).click();
  await expect(second.getByText('Bewaard in je account')).toBeVisible();
  await second.goto('#/');
  await second.getByText('Gastkaas').first().click();
  await expect(second.getByRole('heading', { name: 'Gastkaas' })).toBeVisible();
  await expect.poll(() => second.evaluate(() => new Promise((r) => {
    const open = indexedDB.open('a-point');
    open.onsuccess = () => {
      const req = open.result.transaction('photos').objectStore('photos').count();
      req.onsuccess = () => r(req.result);
    };
  }))).toBe(1);

  // Op het tweede apparaat een proefnotitie: na openen staat die ook op het eerste.
  await second.goto('#/nieuw');
  await second.getByPlaceholder('Welke kaas?').fill('Kaas van apparaat twee');
  await second.getByRole('button', { name: 'Alleen opslaan' }).click();
  await expect(second.getByRole('heading', { name: 'Kaas van apparaat twee' })).toBeVisible();
  await expect.poll(() => [...fake.userRows.values()].some((r) => r.data.name === 'Kaas van apparaat twee')).toBe(true);
  await other.close();

  await page.goto('#/');
  await page.reload();
  await expect(page.getByText('Kaas van apparaat twee').first()).toBeVisible();

  // Uitloggen en dit apparaat wissen: de kaasplank blijft in het account.
  await page.goto('#/account');
  await page.getByRole('button', { name: 'Uitloggen', exact: true }).click();
  await page.getByRole('button', { name: 'Uitloggen en dit apparaat wissen' }).click();
  await expect(page.getByRole('button', { name: 'Inloggen met Google' })).toBeVisible();
  await page.goto('#/?tab=plank');
  await expect(page.getByText('Je kaasplank is nog leeg')).toBeVisible();
  expect([...fake.userRows.values()].filter((r) => r.tbl === 'cheeses')).toHaveLength(2);
});

test('een ander account op hetzelfde apparaat: eerst kiezen om te wissen', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);
  await login(page);
  await page.goto('#/nieuw');
  await page.getByPlaceholder('Welke kaas?').fill('Kaas van Piet');
  await page.getByRole('button', { name: 'Alleen opslaan' }).click();
  await expect.poll(() => fake.userRows.size).toBeGreaterThan(0);
  await page.goto('#/account');
  await page.getByRole('button', { name: 'Uitloggen', exact: true }).click();
  await page.getByRole('button', { name: 'Uitloggen, kaasplank hier laten' }).click();

  // Iemand anders logt in op dit apparaat.
  fake.me = { id: '00000000-0000-4000-8000-0000000000ee', email: 'ander@example.org' };
  fake.userRows = new Map();
  page.on('dialog', (d) => d.accept());
  await login(page, 'Andere Proever');
  await expect(page.getByText('Op dit apparaat staat de kaasplank van een ander account')).toBeVisible();
  expect(fake.userRows.size).toBe(0);
  await page.getByRole('button', { name: 'Wis dit apparaat en haal mijn kaasplank op' }).click();
  await expect(page.getByText('Bewaard in je account')).toBeVisible();
  await page.goto('#/?tab=plank');
  await expect(page.getByText('Je kaasplank is nog leeg')).toBeVisible();
});
