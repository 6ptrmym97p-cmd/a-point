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
  await page.goto('#/profiel');
  await page.getByRole('button', { name: 'Inloggen met Google' }).click();
  await page.getByLabel('Weergavenaam').fill(name);
  if (!listed) await page.getByRole('switch', { name: 'Zichtbaar in de lijst met proevers' }).click();
  await page.getByRole('button', { name: 'Naam opslaan' }).click();
  await expect(page.getByRole('link', { name: 'Account en privacy' })).toBeVisible();
}

/** Een kaas die er al stond van vóór je account (toen à point nog zonder inlog werkte), rechtstreeks in de database. */
async function oldGuestCheese(page: Page, name: string) {
  await page.evaluate(
    (name) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('a-point');
        open.onsuccess = () => {
          const tx = open.result.transaction('cheeses', 'readwrite');
          const now = Date.now();
          tx.objectStore('cheeses').put({ id: 'oude-gastkaas', name, createdAt: now, updatedAt: now });
          tx.oncomplete = () => (open.result.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
    name,
  );
}

test('een kaas voorstellen kan alleen ingelogd', async ({ page }) => {
  await new FakeSupabase().seed().install(page);
  await page.goto('#/aanvullen');
  await expect(page.getByRole('heading', { name: 'Log in om iets voor te stellen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Voorstel versturen' })).toHaveCount(0);
  await login(page);
  await page.goto('#/aanvullen');
  await expect(page.getByRole('button', { name: 'Voorstel versturen' })).toBeVisible();
});

test('recensies lezen kan zonder account, met naam, aantal en wat iemand dronk', async ({ page }) => {
  await new FakeSupabase().seed().install(page);
  await page.goto('#/catalogus/comte');
  const review = page.getByText('Diep nootachtig, met kristallen.');
  await expect(review).toBeVisible();
  await expect(page.getByText('Gedronken: Vin jaune')).toBeVisible();
  // Wat proevers samen proeven komt pas bij twee recensies; bij één staat het al in die recensie.
  await expect(page.getByRole('group', { name: 'Proevers proeven' })).toHaveCount(0);
  await expect(page.getByText('18 maanden oud', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: /Kaasliefhebber.*2 recensies/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Meer' })).toHaveCount(0);

  // Reageren ("stinkerig") vraagt om inloggen, en brengt je daarna terug naar deze kaas.
  await page.getByRole('button', { name: 'Stinkerig!' }).click();
  await expect(page).toHaveURL(/#\/inloggen\?terug=%2Fcatalogus%2Fcomte/);
  await expect(page.getByText('Log in om te reageren.')).toBeVisible();
  await page.getByRole('button', { name: 'Niet nu' }).click();

  await page.getByRole('button', { name: /Kaasliefhebber/ }).click();
  await expect(page).toHaveURL(/#\/proever\//);
  await expect(page.getByText('Proever sinds oktober 2026')).toBeVisible();
  await expect(page.getByText('2 recensies', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Beaufort' })).toBeVisible();
});

test('inloggen met Google, naam kiezen, delen, melden, intrekken en account verwijderen', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);
  const sheet = page.getByRole('dialog');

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
  await expect(page.getByRole('link', { name: 'Account en privacy' })).toBeVisible();

  // Delen: de schakelaar staat de eerste keer uit.
  await page.goto('#/catalogus/comte');
  await page.getByRole('button', { name: 'Beoordeel' }).click();
  const stars = page.getByRole('slider', { name: 'Score' });
  await stars.focus();
  for (let i = 0; i < 8; i++) await stars.press('ArrowRight');
  await page.getByLabel('Erbij gedronken').fill('Chablis 2022');
  await page.getByRole('button', { name: 'nootachtig', exact: true }).click();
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
  // Nu twee proevers nootachtig proefden, staat dat bij wat proevers proeven (de rest noemde maar één).
  const taste = page.getByRole('group', { name: 'Proevers proeven' });
  await expect(taste).toContainText('nootachtig2');
  await expect(taste).not.toContainText('karamel');

  // Reageren en melden kan bij een ander, niet bij jezelf.
  await page.getByRole('button', { name: 'Stinkerig!' }).click();
  await expect(page.getByRole('button', { name: 'Stinkerig! · 1' })).toHaveAttribute('aria-pressed', 'true');
  expect(fake.cheers).toEqual([{ review_id: 'r1', user_id: fake.me.id }]);

  // Vindt een ander jouw recensie stinkerig, dan krijg je een melding, met wie het riep.
  fake.cheers.push({ review_id: mine.id, user_id: '00000000-0000-4000-8000-00000000000b', at: new Date().toISOString() });
  await page.goto('#/profiel');
  await page.reload();
  await page.getByRole('button', { name: 'Meldingen (1 nieuw)' }).click();
  await expect(page.getByText('Kaasliefhebber: “Zo, dat ziet er stinkerig uit zeg!”')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Comté' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Meldingen', exact: true })).toBeVisible();
  await page.goto('#/catalogus/comte');
  // Melden zit achter "…", met een eigen blad in plaats van een venster van de browser.
  await page.getByRole('button', { name: 'Meer' }).click();
  await sheet.getByRole('button', { name: 'Recensie melden' }).click();
  await sheet.getByRole('textbox').fill('reclame');
  await sheet.getByRole('button', { name: 'Melden' }).click();
  await expect(page.getByText('Gemeld. Dank je.')).toBeVisible();
  expect(fake.reports).toEqual([{ review_id: 'r1', reason: 'reclame' }]);

  // De volgende keer staat delen meteen aan; uitzetten trekt de recensie in.
  await page.getByRole('button', { name: 'Bekijk in Mijn kazen' }).click();
  await page.getByText('gedeeld').click();
  await expect(page.getByRole('switch', { name: 'Deel met iedereen' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('switch', { name: 'Deel met iedereen' }).click();
  await page.getByRole('button', { name: 'Opslaan' }).click();
  await expect.poll(() => fake.reviews.has(mine.id)).toBe(false);

  // Account verwijderen: profiel, reacties en kaasplank weg, ook van dit apparaat.
  await page.goto('#/account');
  await page.getByRole('button', { name: 'Account verwijderen' }).click();
  await expect(sheet.getByRole('heading', { name: 'Account verwijderen?' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Account verwijderen' }).click();
  await sheet.getByRole('button', { name: 'Oké' }).click();
  await expect(page.getByRole('button', { name: 'Inloggen met Google' })).toBeVisible();
  expect(fake.profiles.has(fake.me.id)).toBe(false);
  expect(fake.cheers).toEqual([]);
  await page.goto('#/plank');
  await expect(page.getByRole('heading', { name: 'Log in voor je eigen kaasplank' })).toBeVisible();
  expect(await page.evaluate(() => new Promise((r) => {
    const open = indexedDB.open('a-point');
    open.onsuccess = () => {
      const req = open.result.transaction('cheeses').objectStore('cheeses').count();
      req.onsuccess = () => r(req.result);
    };
  }))).toBe(0);
});

test('Proevers staat in de tabbalk; volgen, en hun recensies staan dan onder Volgend', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);

  // Zonder account: rondkijken mag, volgen vraagt om inloggen. Eerst wat iedereen proefde, dan de proevers zelf.
  await page.goto('#/');
  await page.getByRole('link', { name: 'Proevers' }).click();
  await expect(page).toHaveURL(/#\/proevers$/);
  await expect(page.getByText('Volg andere kaasliefhebbers')).toBeVisible();
  await expect(page.getByText('Diep nootachtig, met kristallen.')).toBeVisible();
  await page.getByRole('button', { name: 'Zoeken', exact: true }).click();
  await expect(page.getByRole('button', { name: /Kaasliefhebber.*2 recensies · 0 volgers/ })).toBeVisible();
  await page.getByRole('button', { name: 'Volgen Kaasliefhebber' }).click();
  await expect(page).toHaveURL(/#\/inloggen\?/);
  await expect(page.getByText('Log in om Kaasliefhebber te volgen.')).toBeVisible();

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

  // Zoeken op naam, onder Zoeken.
  await page.getByRole('button', { name: 'Zoeken', exact: true }).click();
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

  // Je eigen profiel staat in de tabbalk.
  await page.getByRole('link', { name: 'Profiel' }).click();
  await expect(page).toHaveURL(/#\/profiel$/);
  await expect(page.getByText('Proever Piet').first()).toBeVisible();
  await expect(page.getByRole('link', { name: '0 volgers' })).toBeVisible();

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

test('Mijn kazen vraagt om inloggen; daarna geproefd, verlanglijst en kaasboeren', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);
  await page.goto('#/');
  await page.getByRole('link', { name: 'Mijn kazen' }).click();
  await expect(page.getByRole('heading', { name: 'Log in voor je eigen kaasplank' })).toBeVisible();
  await page.getByRole('button', { name: 'Nieuwe proefnotitie' }).click();
  await expect(page).toHaveURL(/#\/nieuw$/);
  await expect(page.getByRole('heading', { name: 'Log in voor je eigen kaasplank' })).toBeVisible();

  // Inloggen vanaf hier brengt je terug naar Mijn kazen; een naam kiezen kan later, onder Profiel.
  await page.goto('#/plank');
  await page.getByRole('button', { name: 'Inloggen met Google' }).click();
  await expect(page).toHaveURL(/#\/plank$/);
  await expect(page.getByText('Nog geen kazen geproefd')).toBeVisible();
  await page.getByRole('button', { name: 'Kaasboeren' }).click();
  await expect(page).toHaveURL(/#\/plank\?tab=kaasboeren$/);
  await expect(page.getByRole('button', { name: 'Kaasboer toevoegen' }).first()).toBeVisible();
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
  await page.getByRole('button', { name: 'Bekijk in Mijn kazen' }).click();
  await page.getByRole('button', { name: 'Van je plank halen' }).click();
  await expect(page.getByRole('dialog')).toContainText('Je gedeelde recensie verdwijnt ook online.');
  await page.getByRole('dialog').getByRole('button', { name: 'Van je plank halen' }).click();
  await expect(page.getByText('Nog geen kazen geproefd')).toBeVisible();
  await expect.poll(() => [...fake.reviews.values()].filter((r) => r.user_id === fake.me.id).length).toBe(0);
});

test('een onbekende kaasmaker stel je voor; die gaat naar de beheerder en staat niet meteen op je kaas', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);
  await login(page);

  await page.goto('#/nieuw');
  await page.getByPlaceholder('Welke kaas?').fill('Boerenkaas van Henk');
  await page.getByRole('textbox', { name: 'Maker of affineur' }).fill('Boer Henk');
  await expect(page.getByText('“Boer Henk” staat niet in de lijst.')).toBeVisible();
  await page.getByRole('button', { name: 'Stel voor' }).click();
  await page.getByLabel('Plaats').fill('Stolwijk');
  await page.getByLabel('Toelichting (optioneel)').fill('Kaas van de markt');
  await page.getByRole('button', { name: 'Voorstel versturen' }).click();
  await expect(page.getByText('Bedankt! Je voorstel ligt bij de beheerder.')).toBeVisible();
  expect(fake.contributions).toMatchObject([{ kind: 'maker', target: null, data: { name: 'Boer Henk', place: 'Stolwijk' }, note: 'Kaas van de markt' }]);

  await page.getByRole('button', { name: 'Alleen opslaan' }).click();
  await expect(page.getByRole('heading', { name: 'Boerenkaas van Henk' })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ Huis toevoegen' })).toBeVisible();

  await page.goto('#/profiel');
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

test('je kaasplank staat in je account: met foto terug op een tweede apparaat, en weg van het apparaat bij uitloggen', async ({ page, browser }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);

  // Een kaas van vóór je account komt bij je account zodra je inlogt; tot dan zie je hem niet.
  await page.goto('#/');
  await oldGuestCheese(page, 'Gastkaas');
  await page.goto('#/plank');
  await page.reload();
  // Wie al kazen had, krijgt na de update te zien wat er nieuw is.
  await page.getByRole('dialog', { name: /Nieuw in à point/ }).getByRole('button', { name: 'Fijn' }).click();
  await expect(page.getByRole('heading', { name: 'Log in voor je eigen kaasplank' })).toBeVisible();
  await login(page);
  await expect.poll(() => [...fake.userRows.values()].some((r) => r.tbl === 'cheeses' && r.data.name === 'Gastkaas')).toBe(true);

  // Een kaas met foto.
  await page.goto('#/nieuw');
  await page.getByPlaceholder('Welke kaas?').fill('Fotokaas');
  // Kaasboer, prijs en foto zitten achter één regel; zo blijft een snelle proefnotitie kort.
  await page.getByRole('button', { name: /^Aankoop toevoegen/ }).click();
  await page.locator('input[type=file]:not([capture])').setInputFiles({ name: 'kaas.png', mimeType: 'image/png', buffer: readFileSync('public/icon-192.png') });
  await expect(page.getByRole('button', { name: 'Foto weghalen' })).toBeVisible();
  await page.getByRole('button', { name: 'Alleen opslaan' }).click();
  await expect(page.getByRole('heading', { name: 'Fotokaas' })).toBeVisible();
  await expect.poll(() => fake.files.size).toBe(1);
  await page.goto('#/account');
  await expect(page.getByText('Bewaard in je account')).toBeVisible();

  // Een tweede apparaat met hetzelfde account: alles komt terug, ook de foto.
  const other = await browser.newContext();
  await other.route(/wikimedia\.org|wikipedia\.org/, (route) => route.abort());
  const second = await other.newPage();
  await fake.install(second);
  await second.goto('#/profiel');
  await second.getByRole('button', { name: 'Inloggen met Google' }).click();
  await expect(second.getByRole('link', { name: 'Account en privacy' })).toBeVisible();
  await second.goto('#/plank');
  await expect(second.getByRole('button', { name: 'Geproefd (2)' })).toBeVisible();
  await second.getByText('Fotokaas').first().click();
  await expect(second.getByRole('heading', { name: 'Fotokaas' })).toBeVisible();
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

  await page.goto('#/plank');
  await page.reload();
  await expect(page.getByText('Kaas van apparaat twee').first()).toBeVisible();

  // Uitloggen: alles staat in het account, dus het apparaat wordt gewist en je komt op Ontdekken.
  await page.goto('#/account');
  await page.getByRole('button', { name: 'Uitloggen', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ontdekken' })).toBeVisible();
  await page.goto('#/plank');
  await expect(page.getByRole('heading', { name: 'Log in voor je eigen kaasplank' })).toBeVisible();
  expect([...fake.userRows.values()].filter((r) => r.tbl === 'cheeses')).toHaveLength(3);

  // Weer inloggen: alles is er weer.
  await page.goto('#/profiel');
  await page.getByRole('button', { name: 'Inloggen met Google' }).click();
  await expect(page.getByRole('link', { name: 'Account en privacy' })).toBeVisible();
  await page.goto('#/plank');
  await expect(page.getByRole('button', { name: 'Geproefd (3)' })).toBeVisible();
});

test('uitloggen zonder verbinding: eerst opnieuw proberen; daarna eerst wissen voor een ander account', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);
  await login(page);
  await page.goto('#/nieuw');
  await page.getByPlaceholder('Welke kaas?').fill('Kaas van Piet');
  await page.getByRole('button', { name: 'Alleen opslaan' }).click();
  await expect.poll(() => fake.userRows.size).toBeGreaterThan(0);

  // De server is even onbereikbaar: niet alles staat in het account.
  fake.failSync = true;
  await page.goto('#/nieuw');
  await page.getByPlaceholder('Welke kaas?').fill('Kaas zonder verbinding');
  await page.getByRole('button', { name: 'Alleen opslaan' }).click();
  await expect(page.getByRole('heading', { name: 'Kaas zonder verbinding' })).toBeVisible();
  await page.goto('#/account');
  await page.getByRole('button', { name: 'Uitloggen', exact: true }).click();
  await expect(page.getByText('Nog niet alles is bewaard. Geen verbinding?')).toBeVisible();
  await page.getByRole('button', { name: 'Toch uitloggen' }).click();
  await expect(page.getByRole('heading', { name: 'Ontdekken' })).toBeVisible();
  fake.failSync = false;

  // Iemand anders logt in op dit apparaat.
  fake.me = { id: '00000000-0000-4000-8000-0000000000ee', email: 'ander@example.org' };
  fake.userRows = new Map();
  await login(page, 'Andere Proever');
  await page.goto('#/account');
  await expect(page.getByText('Op dit apparaat staat de kaasplank van een ander account')).toBeVisible();
  expect(fake.userRows.size).toBe(0);
  await page.getByRole('button', { name: 'Wis en haal mijn kaasplank op' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Wis en haal mijn kaasplank op' }).click();
  await expect(page.getByText('Bewaard in je account')).toBeVisible();
  await page.goto('#/plank');
  await expect(page.getByText('Nog geen kazen geproefd')).toBeVisible();
});

test('Ontdekken: net geproefd, de sterren van proevers op de tegels, en alles van iedereen', async ({ page }) => {
  const fake = new FakeSupabase().seed();
  await fake.install(page);
  await page.goto('#/');
  await expect(page.getByRole('heading', { name: 'Net geproefd' })).toBeVisible();
  await expect(page.getByText('Diep nootachtig, met kristallen.')).toBeVisible();
  // Zoeken staat bovenaan; tijdens het zoeken maken de uitgelichte rijen plaats voor de resultaten.
  const search = page.getByPlaceholder(/Zoek in [\d.]+ kazen/);
  await search.fill('Comté');
  await expect(page.getByRole('heading', { name: 'Net geproefd' })).toHaveCount(0);
  await expect(page.getByLabel('4,5 sterren uit 1 recensies').first()).toBeVisible();
  await search.fill('');
  await page.getByRole('link', { name: 'Alle recensies' }).click();
  await expect(page).toHaveURL(/#\/proevers\?tab=iedereen$/);
  await expect(page.getByRole('heading', { name: 'Proevers' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Beaufort', exact: true })).toBeVisible();
});
