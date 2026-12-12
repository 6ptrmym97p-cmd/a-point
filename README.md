# à point

Een persoonlijke kaasplank voor speciaalkazen: Vivino, maar dan voor kaas. Je legt bij de kaasboer in een paar tikken een kaas vast (naam met autocomplete, kaasboer, opgegeven leeftijd en een foto). Later voeg je proefmomenten met sterren toe, en de app laat zien hoe oud de kaas was toen je hem at.

Mobile-first PWA: je zet hem op je beginscherm. Je kaasplank (kazen, scores, notities, foto's) staat in je account (inloggen met Google), zodat je hem op al je apparaten hebt; de app werkt eerst op het toestel en synchroniseert op de achtergrond, dus ook even zonder internet. Openbaar wordt alleen wat je zelf deelt: proefmomenten als recensie op de kaaspagina (zie *Recensies*) en aanvullingen op de catalogus (zie *Gedeelde catalogus*). Zonder Supabase draait de app zonder backend en zonder accounts.

Hoe à point zich verhoudt tot cheese.com, Cultured, Cheesr, Vivino en andere kaassites en -apps, en wat daarvan is overgenomen: [`docs/vergelijking-kaassites.md`](docs/vergelijking-kaassites.md).

## Lokaal draaien

Je hebt Node 20 of nieuwer nodig.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests, ook van het databaseschema van de gedeelde catalogus (in PGlite)
npm run lint       # codecontrole; waarschuwingen tellen als fout
npm run typecheck  # typen controleren
npm run test:e2e   # schermtests in Chromium tegen de productiebuild (bouwt eerst)
npm run build      # productiebuild in dist/
npm run preview    # productiebuild bekijken op http://localhost:4173 (met service worker)
```

De schermtests (`e2e/`) doorlopen de kernflows op een telefoon- en een desktopscherm: nieuwe proefnotitie via de plus, kaasmakers kiezen uit de lijst, beschermde kazen en de filters op Ontdekken, kazen van je plank halen, de pagina's Over, Bronnen en Privacy, de melding *Wat is nieuw* en het foutscherm. Ze falen ook als de Content-Security-Policy iets tegenhoudt. Playwright heeft een Chromium nodig: `npx playwright install chromium`.

De service worker draait alleen in de productiebuild, dus offline gebruik test je met `npm run build && npm run preview`.

## Testen op je iPhone

Safari staat de service worker (offline) en blijvende opslag alleen toe via **HTTPS**. `http://192.168.x.x:5173` werkt voor een snelle blik, maar offline werkt het dan niet. Kies een van deze drie:

1. **Tunnel (snelste):** start de productiebuild en zet er een tijdelijke HTTPS-tunnel voor, bijvoorbeeld met Cloudflare:
   ```bash
   npm run build && npm run preview
   ```
   ```bash
   npx cloudflared tunnel --url http://localhost:4173
   ```
   Open de `https://….trycloudflare.com`-link in Safari op je iPhone.
2. **Lokale HTTPS met mkcert:** maak met [mkcert](https://github.com/FiloSottile/mkcert) een certificaat voor je lokale IP en installeer de root-CA op je iPhone (Instellingen › Algemeen › Info › Certificaatvertrouwen). Dit kost meer werk, maar je bent niet afhankelijk van een tunnel.
3. **Gewoon online zetten** (zie hieronder) en daar testen. Dat is ook je echte installatie.

Op de iPhone: open de link in **Safari** › deelknop › **Zet op beginscherm**. Open daarna één keer de app vanaf het beginscherm terwijl je online bent. Vanaf dan werkt hij ook zonder bereik.

> Tip: data staat per adres. Wat je via de tunnel invoert, zie je niet op je Vercel-adres terug, tenzij je op beide inlogt: dan staat je kaasplank in je account.

## Gratis online zetten

### Vercel (aanrader)
1. Zet deze map in een GitHub-repository.
2. Ga naar [vercel.com](https://vercel.com) › *Add New Project* › kies de repository.
3. Vercel herkent Vite: build command `npm run build`, output `dist`. Klik op *Deploy*.
4. Optioneel: zet bij *Settings › Environment Variables* `SITE_URL` op het adres van je app (voor het deelplaatje in berichtenapps), en de `VITE_…`-variabelen uit de tabel hieronder.

Netlify en Cloudflare Pages werken op dezelfde manier.

### GitHub Pages
In `.github/workflows/deploy.yml` staat een workflow die bij elke push naar `main` eerst de controle draait (lint, typen, tests en schermtests, uit `.github/workflows/ci.yml`) en pas daarna bouwt en publiceert. Faalt de controle, dan blijft de vorige versie online. Dezelfde controle draait bij elke push naar een andere branch en bij elke pull request.
1. Push naar GitHub.
2. Repository › *Settings* › *Pages* › Source: **GitHub Actions**.
3. De app komt op `https://<gebruiker>.github.io/<repository>/`.

Dat werkt zonder extra instellingen, omdat de app relatieve paden (`base: './'`) en hash-routing (`#/kaas/…`) gebruikt.

Optionele instellingen, onder *Settings › Secrets and variables › Actions › Variables*:

| Variabele | Waarvoor |
|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Gedeelde catalogus (zie hieronder) |
| `SENTRY_DSN` | Foutmonitoring (zie hieronder) |
| `CONTACT_URL` | Contactlink op de pagina Over, bv. `mailto:…` of een formulier. Zonder deze variabele: de issues van deze repository. |

Het adres van de site (voor het deelvoorbeeld in WhatsApp en co.) haalt de workflow zelf op, ook als je een eigen domein gebruikt.

### Eigen domein

1. Koop een domein, bijvoorbeeld `apoint.nl`. Een subdomein zoals `app.apoint.nl` is het eenvoudigst.
2. Zet bij je domeinprovider een DNS-record: voor een subdomein een `CNAME` naar `<gebruiker>.github.io`; voor het domein zelf de vier `A`-records van GitHub Pages (zie [de handleiding van GitHub](https://docs.github.com/pages/configuring-a-custom-domain-for-your-github-pages-site)).
3. Repository › *Settings* › *Pages* › *Custom domain*: vul het domein in, wacht tot de controle groen is en zet *Enforce HTTPS* aan.
4. Start de deploy opnieuw. Het deelvoorbeeld en de canonieke link gebruiken dan vanzelf het nieuwe adres. Gebruik je de gedeelde catalogus, zet het nieuwe adres dan ook in Supabase bij *Site URL* en *Redirect URLs*.

**Let op: data hoort bij het adres.** Wie de app al op het oude adres gebruikt, ziet zijn kaasplank op het nieuwe adres niet terug. Verhuis daarom liever vroeg dan laat. Wie ingelogd is, haalt zijn kaasplank op het nieuwe adres gewoon op door weer in te loggen.

## Foutmonitoring (optioneel)

Zonder instelling stuurt de app niets en zit de Sentry-code niet eens in de build. Aanzetten:

1. Maak een gratis project op [sentry.io](https://sentry.io) (platform *Browser JavaScript*). Kies bij het aanmaken van de organisatie de EU als opslaglocatie. [GlitchTip](https://glitchtip.com) werkt ook, met dezelfde instellingen.
2. Zet in het project *Settings › Security & Privacy › Prevent Storing of IP Addresses* aan.
3. Kopieer de DSN (*Settings › Client Keys*) naar de repository-variabele `SENTRY_DSN` en start de deploy opnieuw. De Content-Security-Policy staat het adres van Sentry dan vanzelf toe.

Een foutrapport bevat de foutmelding, het scherm zonder zoekgegevens (de inhoud van stinkertjes en inlogsleutels worden eruit gehaald, zie `src/lib/scrub.ts`), de versie en het soort browser. Geen gebruikersgegevens, cookies, headers of iets van je kaasplank (`src/lib/monitoring.ts`). Dankzij de source maps zie je in Sentry de echte regel in de code. Staat monitoring aan, dan noemt de privacypagina in de app dat vanzelf.

## Wat zit erin

- **Kaasplank**: dicht fotoraster (3 per rij op de telefoon, tot 7 op een breed scherm) met score en huis; zoeken (ook op batchcode) en filteren op stijl, melkdier, land, kaasboer, score en leeftijd. Een kaas haal je van je plank met de prullenbak op de kaaspagina, of meerdere tegelijk met *Kiezen*; wat je ervan deelde, verdwijnt dan ook online.
- **Ontdekken**: blader door ruim 3.000 kazen uit 90 landen of door alle makers (schakelaar *Kazen | Makers*), zonder iets toe te voegen; zet kazen op je verlanglijst of tik op *Gekocht*. Onder de knop *Filters*: stijl, melkdier, land (de grootste landen als knop, alle landen in de keuzelijst) en bescherming (AOP/BOB of IGP/BGA); sorteer op aanbevolen, sterren of A–Z. De lijst laadt vanzelf verder als je scrolt. Zoeken werkt ook op maker.
- **Kaaspagina**: gemiddelde sterren van alle proevers, de verdeling, *Proevers proeven* (de smaaknoten die het vaakst terugkomen, en waar proevers de kaas bij aten en wat ze erbij dronken, zoals de smaakkenmerken op Vivino; `src/lib/social/taste.ts`), de recensies, en bij een beschermde kaas de bescherming en het dossiernummer in het EU-register.
- **Kaasstress** ("Waar heb ik zin in?", bovenaan de Verlanglijst): kies stap voor stap (hard of zacht, korst, dier, smaak uit je eigen proefnotities, land, streek, nieuw of bekend, AOP) en zie na elke keuze hoeveel kazen er overblijven. Vragen die niets meer onderscheiden worden overgeslagen. Logica en tests in `src/lib/mood.ts`.
- **Nieuwe proefnotitie** (de rode ＋): naam met autocomplete en het huis, dan meteen door naar sterren en smaak (*Proeven*), of *Alleen opslaan*. Aankoopgegevens (batchcode, foto, kaasboer, leeftijd met een slider, rauw of gepasteuriseerd, wat je betaalde) zijn vrijwillig; alleen als je er iets van invult, komt er een aankoop bij. Via *Gekocht* of de verlanglijst is het een aankoop.
- **Batchcode-geheugen**: typ je een code die je eerder invoerde, dan stelt de app die kaas en productiedatum voor. Een gedeelde database met codes van anderen vraagt een server; die komt later.
- **Huis**: een kaas op je plank is een kaas van één huis (maker of affineur), zoals een wijn van één domaine. Dezelfde kaas van een ander huis wordt een aparte kaas; op de kaaspagina zie je alle versies naast elkaar per huis en kaasboer, en in Jouw smaak je score per huis. Logica en tests in `src/lib/house.ts`.
- **Makers** (zoals de wijnhuizen bij Vivino): een makerpagina met plaats, website, bron, kaartlink, al zijn kazen en jouw gemiddelde voor dit huis. Een kaas uit de catalogus kan van één maker zijn (*Texelse schapenkaas* van Wezenspyk) en hoort dan bij een soort (*Texelse schapenkaas*), die laat zien wie hem maakt. Een maker of affineur kies je uit de lijst (`src/ui/MakerPicker.tsx`); zelf toevoegen kan niet. Staat hij er niet tussen, dan stel je hem voor vanuit hetzelfde scherm: een beheerder krijgt een mail en keurt goed in de app, daarna staat hij in ieders lijst. Oude, zelf ingetypte namen blijven staan tot je ze verandert. Logica in `src/lib/makers.ts`.
- **Kaaspagina**: kenmerken, gemiddelde score, smaakprofiel, smaaknoten, proefmomenten, aankopen en foto's (kaas, etiket, korst). Onder *Over deze kaas* staan de inleiding van het Wikipedia-artikel, kenmerken uit Wikidata (soort, melk, herkomst, keurmerk, vorm, sinds wanneer) en links naar TasteAtlas, het EU-register en INAO, als die er zijn.
- **Proefmoment**: halve sterren, smaakprofiel-schuiven, smaaknoten in groepen, textuur, waarbij, wat je erbij dronk, met wie, en of je het deelt.
- **Leeftijd bij het eten**: exact (productiedatum) of afgeleid (opgegeven leeftijd + dagen sinds aankoop). Bij Goudse kaas en boerenkaas zie je ook de rijpingsklasse.
- **Kaasboeren**: bovenaan je eigen kaasboeren (waar je koopt, met favorieten), daaronder alle bekende kaasboeren en makers met een paar van hun kazen. Zoeken werkt op kaasboer, plaats én kaas: *Texelse* toont de Texelse kazen en wie ze maakt. Op een makerpagina met veel kazen zoek je binnen zijn kazen.
- **Verlanglijst**, **Jouw smaak** (statistieken, favoriete kaasboeren en top 10).
- **Stinkertje**: stuur iemand een kaastip met jouw score en notitie, onder je weergavenaam (ingelogd) of als *Iemand*. Alles zit in de link, dus er is geen server nodig. De ontvanger zet de kaas met één tik op de eigen verlanglijst.
- **Je kaasplank in je account**: ingelogd met Google synchroniseert de app je kazen, proefnotities, aankopen, kaasboeren, verlanglijst, eigen catalogus en foto's met Supabase, zodat je ze op al je apparaten hebt. De app werkt eerst op het toestel (ook offline) en synchroniseert op de achtergrond; per rij wint de nieuwste versie. Bij uitloggen bewaart de app eerst alles en haalt daarna de kaasplank van het toestel (hij staat in je account); lukt bewaren niet, dan zegt de app dat vóór het uitloggen. Staat er de kaasplank van een ander account, dan vraagt de app eerst om te wissen. Code in `src/lib/sync/`, schema in `supabase/migrations/20261209140000_kaasplank.sql`.
- **App-gevoel**: niet zijwaarts scrollen en niet inzoomen (ook niet met knijpen op iOS), zoals een app.
- **Instellingen**: alleen je account en *Over à point* (versie, alle wijzigingen, contact, *Bronnen en licenties* en *Privacy*). De privacytekst past zich aan: de alinea's over account, voorstellen en foutmonitoring staan er alleen als die aanstaan.
- **Wat is nieuw**: na een update ziet wie de app al gebruikte één keer wat er veranderd is; nieuwe gebruikers krijgen niets te zien.
- **Foutscherm**: loopt een scherm vast, dan zie je geen wit scherm maar een uitleg met *Opnieuw laden*, *Back-up maken* (een noodexport als JSON) en *Naar de kaasplank*. Ontbreekt na een update een oud schermbestand, dan herlaadt de app zichzelf één keer.

- **Recensies** (zoals bij Vivino): op elke kaaspagina het gemiddelde, de verdeling over de sterren en de recensies van anderen, met hun naam, hoeveel ze al deelden, sterren, smaaknoten, notities, leeftijd van de kaas en wat ze erbij dronken. Tik op een naam voor alles wat die proever deelde. Delen doe je per proefmoment (*Deel met iedereen*); de eerste keer staat het uit, daarna onthoudt de app je keuze. Met wie je at, waar je kocht en wat je betaalde gaan nooit mee. Inloggen gaat met Google; je kiest zelf een weergavenaam. Recensies blijven offline leesbaar zoals je ze laatst zag, en wat je deelt zonder verbinding gaat later vanzelf online. Iedereen met een account kan een recensie melden; een beheerder verbergt hem zo nodig (*Nakijken*). Code in `src/lib/social/` en `src/lib/supabase.ts`, schema in `supabase/migrations/20261209000000_recensies.sql`.
- **Volgen**: volg andere proevers (eenrichtingsverkeer, zonder goedkeuring). *Proevers* (`#/proevers`) staat vooraan: tweede in de zijbalk en in de tabbalk op de telefoon, waar het de plek van *Kaasboeren* inneemt (die staan dan als tab op de kaasplank). Onder *Volgend* staan de nieuwste recensies van wie je volgt, met een stuk van de lijst om meer mensen te volgen; onder *Alle proevers* iedereen, ook wie nog niets deelde, met zoeken op naam, per 50 en een knop om vrienden uit te nodigen. Wie nog niemand volgt, begint bij *Alle proevers*. Oude links naar `#/?tab=volgend` gaan naar `#/proevers?tab=volgend`. Wie niet in de lijst wil staan, zet dat uit bij het kiezen van een naam of onder *Account*. Een profiel toont volgers en hoeveel iemand volgt. Schema in `supabase/migrations/20261209120000_volgen.sql` (hooguit 200 keer volgen per dag); schermen in `src/pages/Following.tsx`.
- **Stinkerig** (de knop onder een recensie, als een like): de schrijver ziet hoe vaak, krijgt een melding met wie het riep (“Zo, dat ziet er stinkerig uit zeg!”) en ziet die onder *Meldingen* (de bel op Profiel, met een teller op *Profiel* in de navigatie; `#/meldingen`). Anderen zien alleen het aantal. Code in `src/lib/social/inbox.ts` en `src/pages/Notifications.tsx`, schema in `supabase/migrations/20261210120000_meldingen.sql`.
- **Talen**: Nederlands en Engels (knop op Profiel; onthouden in de browser). Nederlandse tekst is de sleutel: `t('Tekst')` en `tn(n, enkelvoud, meervoud)` in `src/i18n/`, met het Engelse woordenboek in `src/i18n/en.ts`, dat alleen laadt als je Engels kiest. Namen van kazen, makers en kaasboeren worden niet vertaald. Een test (`src/i18n/i18n.test.ts`) zoekt alle `t()`-teksten in de code, de gegevenswoorden en de foutmeldingen van de database op en faalt als er een Engelse vertaling ontbreekt of een `{plek}` niet klopt. Een nieuwe taal: een woordenboek naast `en.ts` en een regel in `LANGS`.
- **Updates**: de app kijkt bij openen, bij terugkomen in de app en elk halfuur of er een nieuwe versie is (`src/lib/update.ts`). Is die er binnen tien seconden na openen, dan herlaadt hij meteen; anders bij de volgende schermwissel, zodat je niets kwijtraakt wat je aan het typen bent. Dat is vooral voor Safari en apps op het beginscherm van iOS, die anders lang een oude versie tonen.

- **Gedeelde catalogus**: mis je een kaas of maker, of klopt er iets niet? Via *Vul aan* op een kaas- of makerpagina, *Kaas niet gevonden?* onder de lijst, of de kaart *Zet deze kaas in de catalogus* bij een eigen kaas stuur je een voorstel in, zonder account of e-mail. Een beheerder krijgt er een mail van en kijkt het na (*Account → Voorstellen nakijken*); daarna staat het bij iedereen in de catalogus, ook offline. Je scores en notities gaan nooit mee. Code in `src/lib/community/`, schema in `supabase/migrations/`.

## Gedeelde catalogus aanzetten (Supabase, gratis)

Zonder deze stappen verschijnen de knoppen voor aanvullen niet en werkt alles zoals voorheen.

1. Maak een gratis project op [supabase.com](https://supabase.com) en kies een regio in de EU (bijvoorbeeld Frankfurt).
2. **SQL Editor**: plak de inhoud van `supabase/migrations/20261205000000_gedeelde_catalogus.sql` en klik *Run*. Dat maakt de tabel met voorstellen, de controles (alleen bekende velden en waarden, hooguit 50 voorstellen per dag per account) en de toegangsregels: iedereen leest goedgekeurde voorstellen, alleen beheerders keuren goed. Wie mag voorstellen, regelt `20261211000000_beveiliging.sql` (zie *Recensies aanzetten*): alleen wie met Google inlogde.
3. **Authentication → Sign In / Providers**: laat *Allow anonymous sign-ins* uit. Voorstellen doe je ingelogd met Google; anonieme accounts zijn in bulk aan te maken en worden niet gebruikt.
4. **Authentication → URL Configuration**: zet *Site URL* op het adres van de app (bijvoorbeeld `https://<gebruiker>.github.io/a-point/`) en zet hetzelfde adres bij *Redirect URLs*.
5. **Authentication → Users → Add user**: maak een gebruiker met je eigen e-mailadres. Maak die beheerder in de SQL Editor:
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'jij@voorbeeld.nl';
   ```
6. Optioneel, handig in de geïnstalleerde app: **Authentication → Email Templates → Magic Link**, zet `{{ .Token }}` in de mail. Dan kun je de code intypen in plaats van op de link te tikken.
7. **Project Settings → API Keys**: kopieer de *Project URL* en de *anon*- of *publishable*-sleutel. Die sleutel is openbaar bedoeld; de toegangsregels in de database beschermen de gegevens.
8. **GitHub → je repository → Settings → Secrets and variables → Actions → Variables**: maak `SUPABASE_URL` en `SUPABASE_ANON_KEY` aan. Start daarna de deploy opnieuw (een push, of *Actions → Deploy naar GitHub Pages → Run workflow*). Lokaal zet je dezelfde waarden als `VITE_SUPABASE_URL` en `VITE_SUPABASE_ANON_KEY` in `.env.local`.

Nakijken doe je in de app via *Account → Voorstellen nakijken* (alleen voor beheerders zichtbaar): neem voorstellen op of wijs ze af (met een reden die de inzender ziet). Proberen zonder Supabase kan met `VITE_COMMUNITY=lokaal npm run dev`: dan gebeurt alles in je eigen browser en ben jij beheerder.

Aanvullingen zijn vrij te gebruiken (CC0), net als Wikidata. Wie iets voorstelt is ingelogd met Google; de database bewaart bij het voorstel alleen het account-id, en dat is via de API voor niemand te lezen. Wordt een account verwijderd, dan blijven goedgekeurde aanvullingen staan.

## Recensies aanzetten (inloggen met Google, gratis)

Bouwt voort op de gedeelde catalogus: doe eerst de stappen hierboven (project, *URL Configuration*, sleutels en de GitHub-variabelen). Zonder deze stappen zie je geen recensies en geen *Account* in Instellingen.

1. **Supabase → SQL Editor**: plak de inhoud van `supabase/migrations/20261209000000_recensies.sql` en klik *Run*. Dat maakt profielen (een unieke weergavenaam), recensies en meldingen, met de toegangsregels: iedereen leest, alleen wie met Google inlogde deelt, en alleen de eigen recensies; hooguit 100 nieuwe recensies per dag per account. Doe daarna hetzelfde, in deze volgorde, met:
   - `supabase/migrations/20261209120000_volgen.sql`: volgen, de tijdlijn *Volgend* en de lijst met alle proevers (met de keuze om niet in de lijst te staan);
   - `supabase/migrations/20261209130000_moderatie.sql`: een mail naar de beheerders bij elk nieuw voorstel (zie *Mail bij voorstellen* hieronder);
   - `supabase/migrations/20261209140000_kaasplank.sql`: je kaasplank in je account, met de privé-bucket `fotos` voor foto's;
   - `supabase/migrations/20261210000000_ontdekken.sql`: de nieuwste recensies van iedereen, de sterren per kaas en de knop *Stinkerig!*;
   - `supabase/migrations/20261210120000_meldingen.sql`: *Meldingen* voor de schrijver van een recensie. Zonder deze blijft *Meldingen* leeg; de knop werkt wel;
   - `supabase/migrations/20261211000000_beveiliging.sql`: voorstellen alleen nog na inloggen met Google, en triggerfuncties niet via de API. Zet daarna *Allow anonymous sign-ins* uit (Authentication → Sign In / Providers).

   Had je recensies al aan staan? Draai dan alleen de migraties die nog ontbreken, op volgorde, vóór je de nieuwe versie live zet. Ze zijn allemaal veilig om opnieuw te draaien. Supabase waarschuwt mogelijk voor *destructive operations*: dat zijn regels als `drop policy if exists`, die meteen opnieuw worden aangemaakt.
2. **Google Cloud Console** ([console.cloud.google.com](https://console.cloud.google.com)): maak een project. Ga naar *Google Auth Platform → Branding* (vroeger *OAuth consent screen*): app-naam *à point*, je e-mailadres als contact, en bij *Audience* kies je *External* en zet je de app *In production*. Bij *Data access* volstaan `openid`, `…/auth/userinfo.email` en `…/auth/userinfo.profile`; daarvoor hoeft Google de app niet te keuren.
3. **Google → Clients → Create client → Web application**. Bij *Authorized JavaScript origins* het adres van de app zonder pad (bijvoorbeeld `https://<gebruiker>.github.io`). Bij *Authorized redirect URIs* het terugadres van Supabase: `https://<project>.supabase.co/auth/v1/callback` (Supabase toont het precies bij de Google-provider). Kopieer *Client ID* en *Client secret*.
4. **Supabase → Authentication → Sign In / Providers → Google**: zet aan, plak Client ID en Client secret, en sla op.
5. **Supabase → Authentication → URL Configuration**: controleer dat het adres van de app (met `/` aan het eind, bijvoorbeeld `https://<gebruiker>.github.io/a-point/`) bij *Redirect URLs* staat. Lokaal testen? Zet er ook `http://localhost:5173/` bij.
6. Start de deploy opnieuw en open *Instellingen → Account → Inloggen met Google*.

Beheer: gemelde recensies staan bovenaan *Nakijken*, met *Verbergen* en *Niets aan de hand*. Je kunt daar ook met Google inloggen; maak dat account beheerder met `insert into public.admins (user_id) select id from auth.users where email = 'jij@gmail.com';`. Iemand die de spelregels blijft overtreden blokkeer je in *Authentication → Users → … → Ban user*.

**Mail bij voorstellen** (optioneel): maak een gratis account bij [Resend](https://resend.com) en een API-sleutel. Zet in Supabase onder *Project Settings → Vault → Secrets* (of *Integrations → Vault*) de geheimen `resend_api_key` (de sleutel) en `moderator_email` (een of meer adressen, met komma's ertussen). Optioneel: `app_url` (het adres van de app, voor een link naar het nakijken) en `mail_from` (afzender op je eigen, bij Resend geverifieerde domein). Zonder eigen domein mailt Resend alleen naar het adres van je eigen Resend-account. Zonder deze geheimen gaat er geen mail en zie je voorstellen alleen in de app.

Privacy: Google geeft naam, e-mailadres en een link naar de profielfoto door; Supabase bewaart die in `auth.users`, die via de API voor niemand leesbaar is. Openbaar zijn alleen de weergavenaam (in de lijst met proevers, tenzij je dat uitzet), de gedeelde recensies en wie wie volgt. De kaasplank in je account (`user_rows` en de bucket `fotos`) is alleen via `sync_push`/`sync_pull` en je eigen map te bereiken. *Account verwijderen* in de app wist je foto's in Storage, en daarna profiel, recensies, meldingen, volgen, de bewaarde kaasplank en de inlog zelf (`delete_my_account`). Zou Supabase dat laatste ooit weigeren, dan meldt de app dat en verwijder je de gebruiker met de hand in *Authentication → Users*.

## Aanpassen

| Wat | Waar |
|---|---|
| Grenzen van de rijpingsklassen | `src/config/ripeness.ts` (de gangbare grenzen; nog niet tegen de officiële tekst gecontroleerd) |
| Catalogus, handmatig (153 kazen, waaronder één grapje) | `src/data/catalog.json`. Velden die niet zeker zijn, zijn weggelaten. |
| Catalogus uit Wikidata (1.064 kazen, CC0) | `src/data/catalog-wikidata.json` (784 kazen met een land van herkomst en een Nederlandse of Engelse naam; industriële kaas, smeerkaas en merknamen eruit) en `src/data/catalog-wikidata-meer.json` (280 kazen die die lijst miste: het land afgeleid uit de streek, de soort of de beschrijving, de naam in de taal van het land). `scripts/build-wikidata-meer.py` laat gerechten, bedrijven, smeltkaasmerken, algemene soorten en kazen die al in de catalogus staan weg (ook onder een andere naam, in een andere taal of als beschermde naam), met handmatig nagekeken uitzonderingen in het script. Verversen met `scripts/update-wikidata-catalog.sh`, dat beide bouwt. |
| Catalogus uit Wikipedia-lijsten (1.819 kazen) | `src/data/catalog-lists.json`, uit ruim dertig lijsten per land en melksoort (CC BY-SA; de app noemt bij elke kaas de lijst). Alleen feiten: naam, land, streek, melk, stijl, maker, keurmerk. Kazen die al in de catalogus staan, slaan we over. Opnieuw oogsten met de scripts in `scripts/lists/` (zie `build.py`); draai daarna in deze volgorde `scripts/build-makers.py`, `scripts/build-catalog-details.py` (vult ook stijl en melk aan uit Wikidata) en `scripts/build-catalog-images.py --aanvullen`. |
| Makers (2.423 uit 36 landen, waarvan 156 Nederlandse) | `src/data/makers.json` en `src/data/makers-eu.json`, opgebouwd met `scripts/build-makers.py` uit zes bronnen: handmatige Nederlandse makers met bron (`scripts/data/makers-nl.json`), kaasboerderijen uit OpenStreetMap (© OpenStreetMap-bijdragers, ODbL; `scripts/osm-kaasmakers.overpass`, provincie en plaats zo nodig via de PDOK Locatieserver met `scripts/osm-provincies.py`), erkende kaasmakers uit de openbare registers van het COKZ (`scripts/cokz-makers.py` → `scripts/data/cokz-makers.json`; met de hand gekozen per erkenningsnummer, want het register zegt niet wat een bedrijf maakt), makers uit de Wikipedia-lijsten, de fabrikant volgens Wikidata (P176), die bekende kazen aan hun huis koppelt, en 2.205 kaasmakers uit de andere EU-landen, de EER-landen en Zwitserland, en van buiten Europa (Verenigd Koninkrijk, Verenigde Staten, Canada, Australië, Nieuw-Zeeland, Oekraïne, Bosnië en Herzegovina) volgens de lijsten van erkende zuivelbedrijven in TRACES (Europese Commissie). Voor die laatste groep zijn het de lijsten van bedrijven die zuivel naar de EU mogen leveren: vooral grote exporteurs, waarvan alleen de kaasmakers zijn gekozen; bekende kaasmakers zonder kaaswoord in de naam (*Neal's Yard Dairy*, *Rogue Creamery*) staan er met naam in het script bij. Die laatste staan in `makers-eu.json`, dat de app pas laadt als hij makers nodig heeft (`loadBuiltInMakers()` in `src/lib/makers.ts`), zodat de catalogus bij het openen niet zwaarder wordt. `scripts/traces-zuivel.py <map>` haalt per land de openbare lijst op (alleen de openbare JSON van de publicatiepagina); `scripts/eu-makers.py <map>` kiest daaruit de verwerkingsbedrijven met een kaaswoord in de naam (per taal: *fromagerie*, *caseificio*, *quesería*, *Käserei*, *sýrárna*, *juustola*, *ysteri*, *cheese*, …), laat handel, ijs en grote concerns weg, schoont de naam op (geen rechtsvorm of eigenaar) en schrijft `scripts/data/eu-makers.json`. Alleen naam, soort, woonplaats, regio en erkenningsnummer; geen adres. Een maker die al bekend was uit hetzelfde land krijgt alleen plaats, regio en erkenningsnummer erbij. |
| Beschermde kazen (eAmbrosia, Europese Commissie) | `src/data/catalog-gi.json`, gebouwd met `scripts/build-gi-catalog.py` uit het register van beschermde benamingen (`--ophalen` haalt de openbare API op naar `scripts/data/eambrosia-kazen.json`; 284 kazen). Een laag over de catalogus (`src/lib/catalogOverlay.ts`): welke kazen BOB (AOP) of BGA (IGP) zijn, met dossiernummer; 35 beschermde kazen die nog ontbraken; officiële namen waar de lijstnaam rommelig was (*Roncal D.O.P*, *Χαλλούμι/Halloumi/Hellim*); 181 kazen die dubbel stonden, samengevoegd; en 53 items die geen kaas zijn (gerechten, merken, lijstkoppen), weggelaten. Wat bij het nalopen van de hele catalogus met de hand is gevonden (dubbele, geen kaas, namen, landen) staat in `scripts/data/catalogus-nagelopen.json`; het script neemt dat mee. Het oude id van een samengevoegde kaas wijst naar de kaas die bleef, dus links, recensies en kazen op je plank blijven werken. Koppelingen die niet vanzelf gaan staan met de hand in het script. Hergebruik met bronvermelding (besluit 2011/833/EU). |
| Soort, korst, melkdier en rauwe melk (alle 2.872 kazen nagelopen) | `src/data/catalog-indeling.json`, gebouwd met `scripts/build-indeling.py` uit Wikidata (`scripts/data/wikidata-indeling.json`, CC0), de omschrijvingen en de naam, en daarna per kaas met de hand nagelopen (`scripts/data/indeling-hand.json`, 1.171 kazen; `null` wist een veld). Soorten: vers, zacht, halfhard, hard, blauw, pasta filata, pekelkaas, weikaas, smelt- en smeerkaas. Korsten: witte schimmelkorst, gewassen, natuurlijk, coating of was, zonder. `applyIndeling` in `src/lib/catalogIndeling.ts` legt het over de catalogus: een kaas in die lijst krijgt precies die waarden, en wat onbekend is blijft leeg (bij zo'n 1.170 weinig bekende kazen, vooral Italiaanse streekkazen zonder omschrijving). De oude soorten *witte korst* en *gewassen korst* uit eerdere versies leest de app als zachte kaas met die korst (`src/lib/kind.ts`). |
| Kazen van makers (handmatig) | `src/data/catalog-makers.json`, gemaakt uit `scripts/data/makers-nl.json`. Onbekende velden blijven leeg; liever niets dan iets verkeerds. |
| Catalogusfoto's (970 kazen) | `src/data/catalog-images.json`: foto's van Wikimedia Commons met maker en licentie, die de app bij elke foto vermeldt. Opnieuw opbouwen met `scripts/wikidata-cheese-images.rq` en `scripts/build-catalog-images.py`; daarna vult `scripts/build-catalog-images-meer.py --zoeken` (met `--zonder-wikipedia` alleen via Wikidata en Commons) aan met de hoofdfoto van Wikipedia-artikelen in alle talen, de Commons-categorie van de kaas en een strenge zoekopdracht op Commons (alleen bestanden in een kaascategorie, met de kaasnaam in de bestandsnaam). Foto's van gebouwen, schilderijen, gerechten en logo's vallen af; met de hand afgekeurde bestanden staan in `AFGEKEURD`. Eenmaal bekeken foto's werken ook offline. |
| Extra kenmerken per kaas (2.865 kazen) | `src/data/catalog-details.json`, uit Wikidata (CC0), in het Nederlands, met `src/data/catalog-details-en.json` als Engelse laag (alleen wat verschilt; laadt alleen in het Engels). Opnieuw opbouwen met `scripts/wikidata-details-base.rq`, `scripts/wikidata-details-values.rq` en `scripts/build-catalog-details.py`. Omschrijvingen die Wikidata alleen in het Engels heeft, vertaalt `scripts/data/omschrijvingen-nl.json` (een lege tekst laat de omschrijving weg); het script meldt welke nog ontbreken. Omschrijvingen die alleen een land noemen vallen weg. Handmatige kazen worden alleen gekoppeld als naam en land overeenkomen. Het bestand laadt pas als je een kaas opent. |
| Wikipedia-inleiding | Haalt de app online op uit de Wikipedia-samenvatting (CC BY-SA 4.0, met naamsvermelding en link onder de tekst) en bewaart hem daarna voor offline. Alleen als het artikel in de taal van de app is; anders een link naar het artikel. Logica in `src/lib/details.ts`. |
| Grapjes | `src/content/grapjes.ts`: alle cheesy grapjes, per plek in de app (opslaan of delen van een proefnotitie, "Net geproefd", de Kaasstress-kaart, je proevernaam kiezen, uitloggen, gekocht van je verlanglijst, stinkertje sturen, lege plank, verlanglijst, meldingen en Volgend, niets gevonden, een kapotte link en het foutscherm). De app kiest er willekeurig één; een grapje zonder Engelse versie verschijnt alleen in het Nederlands. Bovenin het bestand staan de regels; `src/content/grapjes.test.ts` bewaakt ze (lengte, geen links, elke plek minstens één). Iemand anders laten meeschrijven: geef die persoon schrijfrechten op GitHub (*Settings → Collaborators*), laat wijzigingen via een pull request lopen en zet op `main` een regel dat een pull request nodig is (*Settings → Branches*), want alles op `main` gaat meteen live. |
| Smaaknoten, textuur, waarbij | `src/lib/labels.ts` (Nederlands; de Engelse woorden in `src/i18n/en.ts`) |
| Kleuren en typografie | `@theme` in `src/index.css`: wit, Edammer-rood, Goudse-geel en Schibsted Grotesk (OFL, offline meegeleverd). Componenten gebruiken alleen die tokens. Zonder foto tekent `src/ui/CheeseArt.tsx` een punt kaas naar soort en korst. |
| Kaasmerkcode → productiedatum | `src/decoders/index.ts`. Voeg per maker een decoder toe. Er staan bewust nog geen regels in. |
| Versie en *Wat is nieuw* | Verhoog `version` in `package.json` en zet bovenaan `CHANGELOG` in `src/lib/version.ts` wat gebruikers merken. Een test controleert dat die twee gelijk zijn. |
| Teksten Over, Bronnen, Privacy, Spelregels | `src/pages/About.tsx` en `src/pages/legal.tsx` (Bronnen, Privacy en Spelregels per taal). Pas `Updated` aan als je iets verandert. |
| Logo, app-iconen en deelplaatje | Het logo is een kleine letter à in wit op Edammer-rood, met als accent een geel kaaspuntje (à point: precies rijp). `scripts/logo.py` tekent `public/favicon.svg` en `public/icon.svg`; `node scripts/logo-png.mjs` maakt daaruit met Playwright `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` en het deelplaatje `og-image.png` (1200 × 630). In de app staat het logo via `Wordmark` in `src/ui/Logo.tsx`. |
| Content-Security-Policy | `htmlHead` in `vite.config.ts`. Een nieuwe externe dienst? Zet zijn adres erbij, anders blokkeert de browser hem (de schermtests merken dat). |
| Namen van fotomakers | `scripts/fotomakers.py` maakt ze leesbaar (geen wiki-handtekeningen of `User:`); de fotoscripts gebruiken het, en los draaien schoont `src/data/catalog-images.json` op. |

## Datamodel

`cheeses` → `purchases` (een stuk, met kaasboer, leeftijd en kaasmerk) → `tastings`. Daarnaast `shops`, `wishlist`, `userCatalog` (je eigen catalogus) en `photos` (blobs). Van de gedeelde catalogus bewaart de app `community` (goedgekeurde aanvullingen, voor offline) en `myContributions` (je eigen voorstellen en hun stand); voor recensies `reviewCache` (recensies per kaas, voor offline) en `sharedReviews` (welke versie van een gedeeld proefmoment online staat). Die gaan niet mee in de noodback-up en niet naar je account. Voor de sync onthoudt `syncMarks` per rij welke versie (`updatedAt`) in je account staat, en `settings` bewaart `sync.owner` (bij welk account dit toestel hoort), `sync.cursor` (tot welke wijziging is opgehaald) en `sync.at`. Een proefmoment heeft `shared: true` als je het deelt; de recensie online heeft hetzelfde id. Wie je volgt en de eerste bladzijde van *Volgend* staan in `localStorage` (`a-point.volgend`, `a-point.tijdlijn`), zodat knoppen meteen kloppen en de tijdlijn offline te lezen is.

Elke rij heeft een UUID, `createdAt`, `updatedAt` en `deletedAt` (zacht verwijderen). Synchroniseren, bijvoorbeeld met Supabase, kan later met een simpele "laatste schrijver wint" op `updatedAt`.

## Stack

Vite, React, TypeScript, Tailwind CSS v4, Dexie (IndexedDB), vite-plugin-pwa (Workbox), Vitest en Playwright. Schermen laden pas als je ze opent (`React.lazy`); React, Dexie en de catalogus staan elk in een eigen bestand, zodat een update van de app die niet opnieuw laat ophalen. Optioneel: Sentry voor foutmonitoring. Voor de gedeelde catalogus en recensies: Supabase (Postgres met row level security, inloggen met Google via PKCE), aangesproken via de REST-API zonder extra bibliotheek, en PGlite om het schema te testen.

## Licentie

© 2026 de maker van à point. Alle rechten voorbehouden: de code is zichtbaar, maar niet vrij te hergebruiken. De catalogusgegevens houden de licentie van hun bron (Wikidata CC0, Wikipedia CC BY-SA 4.0, OpenStreetMap ODbL); zie `LICENSE` en in de app *Instellingen › Over › Bronnen en licenties*.
