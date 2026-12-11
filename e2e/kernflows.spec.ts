import { expect, test } from './fixtures.ts';

test('plusknop: nieuwe proefnotitie, meteen proeven en terugzien op de kaasplank', async ({ page }) => {
  await page.goto('./#/nieuw');
  await expect(page.getByRole('heading', { name: 'Nieuwe proefnotitie' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Proeven' })).toBeDisabled();

  await page.getByPlaceholder('Welke kaas?').fill('Proefkaas van de test');
  await page.getByRole('textbox', { name: 'Maker of affineur' }).fill('Captein');
  await page.getByRole('button', { name: 'Proeven' }).click();

  // Meteen door naar de proefnotitie.
  const stars = page.getByRole('slider', { name: 'Score' });
  await stars.focus();
  for (let i = 0; i < 8; i++) await stars.press('ArrowRight');
  await expect(stars).toHaveAttribute('aria-valuenow', '4');
  await page.getByRole('button', { name: 'Proefmoment opslaan' }).click();

  await expect(page.getByRole('heading', { name: 'Proefkaas van de test' })).toBeVisible();
  await expect(page.getByText('1 proefmoment')).toBeVisible();
  await expect(page.getByRole('button', { name: /Kaasboerderij Captein/ })).toBeVisible();
  await expect(page.getByLabel('4,0 van 5 sterren').first()).toBeVisible();
  // Niets over de aankoop ingevuld: dan ook geen lege aankoop.
  await expect(page.getByText('Nog geen aankopen.')).toBeVisible();

  // En in Mijn kazen.
  await page.goto('./#/plank');
  await expect(page.getByRole('heading', { name: 'Mijn kazen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Geproefd (1)' })).toBeVisible();
  await expect(page.getByText('Proefkaas van de test').first()).toBeVisible();
});

test('een kaasmaker kies je uit de lijst; een zelf getypte naam wordt niet opgeslagen', async ({ page }) => {
  await page.goto('./#/nieuw');
  await page.getByPlaceholder('Welke kaas?').fill('Boerenkaas van de test');
  const house = page.getByRole('textbox', { name: 'Maker of affineur' });
  await house.fill('Capt');
  await page.getByRole('button', { name: /^Kaasboerderij Captein/ }).click();
  await expect(house).toHaveValue('Kaasboerderij Captein');

  await house.fill('Boer Henk');
  await expect(page.getByText('“Boer Henk” staat niet in de lijst.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Alleen opslaan' }).click();
  await expect(page.getByRole('heading', { name: 'Boerenkaas van de test' })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ Huis toevoegen' })).toBeVisible();

  // Bewerken: een naam uit de lijst (ook verkort) koppelt het huis.
  await page.getByRole('button', { name: '+ Huis toevoegen' }).click();
  await page.getByRole('textbox', { name: 'Maker / boerderij' }).fill('Captein');
  await expect(page.getByText('Kaasboerderij Captein', { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Opslaan' }).click();
  await expect(page.getByRole('button', { name: /Kaasboerderij Captein/ })).toBeVisible();
});

test('over, bronnen en privacy zijn te vinden vanuit Profiel', async ({ page }) => {
  await page.goto('./#/instellingen');
  await expect(page).toHaveURL(/#\/profiel$/);
  await page.getByRole('link', { name: /Over à point.*Versie/ }).click();
  await expect(page.getByRole('heading', { name: 'Over à point' })).toBeVisible();
  await expect(page.getByText(/Versie \d+\.\d+\.\d+/).first()).toBeVisible();

  await page.getByRole('link', { name: /Bronnen en licenties/ }).click();
  await expect(page.getByText(/ODbL/).first()).toBeVisible();
  await page.goBack();
  await page.getByRole('main').getByRole('link', { name: /Privacy/ }).click();
  await expect(page.getByText(/Geen account, geen cookies/)).toBeVisible();
});

test('een nieuwe gebruiker krijgt geen melding "wat is nieuw"', async ({ page }) => {
  await page.goto('./#/');
  await expect(page.getByRole('heading', { name: 'Ontdekken' })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByRole('dialog', { name: /Nieuw in à point/ })).toHaveCount(0);
});

test('wie al kazen had, ziet na de update wat er nieuw is', async ({ page }) => {
  await page.goto('./#/nieuw');
  await page.getByPlaceholder('Welke kaas?').fill('Oude kaas');
  await page.getByRole('button', { name: 'Alleen opslaan' }).click();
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

test('kazen van je plank halen: één vanaf de kaaspagina, of meerdere tegelijk', async ({ page }) => {
  const sheet = page.getByRole('dialog');
  for (const name of ['Weg-kaas één', 'Weg-kaas twee', 'Weg-kaas drie']) {
    await page.goto('./#/nieuw');
    await page.getByPlaceholder('Welke kaas?').fill(name);
    await page.getByRole('button', { name: 'Alleen opslaan' }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }

  // Op de kaaspagina: de prullenbak bovenin.
  await page.getByRole('button', { name: 'Van je plank halen' }).click();
  await expect(sheet.getByRole('heading', { name: 'Weg-kaas drie van je plank halen?' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Van je plank halen' }).click();
  await expect(page.getByRole('button', { name: 'Geproefd (2)' })).toBeVisible();

  // Op de plank: Kiezen, aantikken en in één keer weg.
  await page.getByRole('button', { name: 'Kiezen' }).click();
  await expect(page.getByRole('button', { name: 'Kies kazen' })).toBeDisabled();
  await page.getByRole('button', { name: /Weg-kaas één/ }).click();
  await page.getByRole('button', { name: /Weg-kaas twee/ }).click();
  await expect(page.getByRole('button', { name: /Weg-kaas één/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '2 kazen weghalen' }).click();
  await expect(sheet.getByRole('heading', { name: '2 kazen van je plank halen?' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Van je plank halen' }).click();
  await expect(page.getByText('Nog geen kazen geproefd')).toBeVisible();
});

test('kaasmakers uit heel Europa en daarbuiten: kies een land en een regio, en zie waar de maker vandaan komt', async ({ page }) => {
  await page.goto('./#/');
  await page.getByRole('tab', { name: 'Makers' }).click();
  await expect(page).toHaveURL(/#\/\?wat=makers$/);
  // Nederland staat voorop; de andere landen komen uit de EU-lijsten, die los worden geladen.
  await expect(page.getByRole('button', { name: 'Nederland', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Italië', exact: true }).click();
  await page.getByRole('button', { name: 'Emilia-Romagna', exact: true }).click();
  await page.getByRole('button', { name: /4 Madonne Caseificio dell'Emilia/ }).click();

  await expect(page.getByRole('heading', { name: "4 Madonne Caseificio dell'Emilia" })).toBeVisible();
  await expect(page.getByText('Modena, Emilia-Romagna, Italië')).toBeVisible();
  await expect(page.getByText(/EU-lijst erkende zuivelbedrijven \(TRACES\) · erkenningsnummer 08 261/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'EU-lijst' })).toHaveAttribute('href', /webgate\.ec\.europa\.eu\/tracesnt/);

  // Ook van buiten de EU: een Engelse cheddarmaker, onder zijn graafschap.
  await page.goto('./#/?wat=makers');
  await page.getByRole('button', { name: 'Verenigd Koninkrijk', exact: true }).click();
  await page.getByRole('button', { name: 'Somerset', exact: true }).click();
  await page.getByRole('button', { name: /Keen's Cheddar/ }).click();
  await expect(page.getByRole('heading', { name: "Keen's Cheddar" })).toBeVisible();
  await expect(page.getByText('Wincanton, Somerset, Verenigd Koninkrijk')).toBeVisible();

  // Rechtstreeks naar de makerpagina, vers geladen: ook dan is hij bekend.
  await page.goto('./#/maker/4-madonne-caseificio-dell-emilia');
  await page.reload();
  await expect(page.getByRole('heading', { name: "4 Madonne Caseificio dell'Emilia" })).toBeVisible();

  // Een kaas van deze maker: kiezen uit de lijst, en na herladen linkt de kaaspagina naar het huis.
  await page.goto('./#/nieuw');
  await page.getByPlaceholder('Welke kaas?').fill('Parmigiano van de test');
  const house = page.getByRole('textbox', { name: 'Maker of affineur' });
  await house.fill('4 Madonne');
  await page.getByRole('button', { name: /^4 Madonne Caseificio dell'Emilia/ }).click();
  await page.getByRole('button', { name: 'Alleen opslaan' }).click();
  await expect(page.getByRole('heading', { name: 'Parmigiano van de test' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: /4 Madonne Caseificio dell'Emilia/ }).click();
  await expect(page.getByText(/erkenningsnummer 08 261/)).toBeVisible();
});

test('beschermde kazen uit het EU-register: filteren, alle landen, en oude links naar dubbele kazen', async ({ page }) => {
  await page.goto('./#/');
  // De filters zitten achter één knop. Alle landen staan in de keuzelijst, ook die zonder eigen knop.
  await page.getByRole('button', { name: 'Filters' }).click();
  const land = page.getByRole('combobox', { name: 'Land' });
  await land.selectOption('Zweden');
  await page.getByRole('button', { name: 'AOP of IGP', exact: true }).click();
  await page.getByRole('button', { name: /^Kaffeost/ }).click();
  await expect(page.getByRole('heading', { name: 'Kaffeost' })).toBeVisible();
  await expect(page.getByText('Zweden', { exact: false }).first()).toBeVisible();
  await expect(page.getByText(/Beschermde oorsprongsbenaming · PDO-SE-03014/)).toBeVisible();

  // Een BGA heet ook zo, met IGP als label.
  await page.goto('./#/catalogus/gi-edam-holland');
  await expect(page.getByRole('heading', { name: 'Edam Holland' })).toBeVisible();
  await expect(page.getByText(/Beschermde geografische aanduiding · PGI-NL-0329/)).toBeVisible();

  // Stond een kaas dubbel, dan komt het oude adres uit bij de kaas die bleef.
  await page.goto('./#/catalogus/wp-roncal-d-o-p');
  await expect(page.getByRole('heading', { name: 'Roncal', exact: true })).toBeVisible();
});

test('extra kazen uit Wikidata: te vinden, en onder een echt land', async ({ page }) => {
  await page.goto('./#/');
  await page.getByRole('searchbox', { name: 'Zoek kazen' }).fill('Wigmore');
  await page.getByRole('button', { name: /^Wigmore/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Wigmore' })).toBeVisible();
  await expect(page.getByText('Verenigd Koninkrijk', { exact: false }).first()).toBeVisible();

  // Engelse en Schotse kazen staan onder het Verenigd Koninkrijk, niet onder een eigen "land".
  await page.goto('./#/');
  await page.getByRole('button', { name: 'Filters' }).click();
  const land = page.getByRole('combobox', { name: 'Land' });
  await expect(land.locator('option', { hasText: /^Engeland/ })).toHaveCount(0);
  await expect(land.locator('option', { hasText: /^Indonesië/ })).toHaveCount(1);
});

test('de navigatie: Ontdekken, Mijn kazen en Profiel; oude adressen komen goed uit', async ({ page }) => {
  await page.goto('./#/');
  await expect(page.getByRole('heading', { name: 'Ontdekken' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ontdekken' })).toHaveAttribute('aria-current', 'page');

  await page.getByRole('link', { name: 'Mijn kazen' }).click();
  await expect(page.getByRole('heading', { name: 'Mijn kazen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nieuwe proefnotitie' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Verlanglijst' }).click();
  await expect(page).toHaveURL(/#\/plank\?tab=verlanglijst$/);
  await page.getByRole('button', { name: 'Kaasboeren' }).click();
  await expect(page).toHaveURL(/#\/plank\?tab=kaasboeren$/);
  await expect(page.getByRole('button', { name: 'Kaasboer toevoegen' }).first()).toBeVisible();

  await page.getByRole('link', { name: 'Profiel' }).click();
  await expect(page.getByRole('heading', { name: 'Profiel' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Jouw smaak/ })).toBeVisible();

  // Oude adressen van voor de nieuwe indeling.
  for (const [old, now] of [
    ['./#/?tab=plank', /#\/plank$/],
    ['./#/verlanglijst', /#\/plank\?tab=verlanglijst$/],
    ['./#/kaasboeren', /#\/plank\?tab=kaasboeren$/],
    ['./#/instellingen', /#\/profiel$/],
  ] as const) {
    await page.goto(old);
    await expect(page).toHaveURL(now);
  }
});
