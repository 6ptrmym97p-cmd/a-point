# à point

Een persoonlijke kaasplank voor speciaalkazen: Vivino, maar dan voor kaas. Je legt bij de kaasboer in een paar tikken een kaas vast (naam met autocomplete, kaasboer, opgegeven leeftijd en een foto). Later voeg je proefmomenten met sterren toe, en de app laat zien hoe oud de kaas was toen je hem at.

Mobile-first PWA: je zet hem op je beginscherm en hij werkt zonder internet. Je eigen data (kazen, scores, notities, foto's) staat alleen lokaal in IndexedDB, zonder account. Alleen de catalogus kan gedeeld worden: gebruikers vullen kazen en makers aan, en na nakijken ziet iedereen ze (zie *Gedeelde catalogus*). Zonder die instelling werkt de app helemaal zonder backend.

## Lokaal draaien

Je hebt Node 20 of nieuwer nodig.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests, ook van het databaseschema van de gedeelde catalogus (in PGlite)
npm run build      # productiebuild in dist/
npm run preview    # productiebuild bekijken op http://localhost:4173 (met service worker)
```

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

> Tip: data staat per adres. Wat je via de tunnel invoert, zie je niet op je Vercel-adres terug. Gebruik **Instellingen › Exporteer** en **Importeer** om data mee te nemen.

## Gratis online zetten

### Vercel (aanrader)
1. Zet deze map in een GitHub-repository.
2. Ga naar [vercel.com](https://vercel.com) › *Add New Project* › kies de repository.
3. Vercel herkent Vite: build command `npm run build`, output `dist`. Klik op *Deploy*.

Netlify en Cloudflare Pages werken op dezelfde manier.

### GitHub Pages
In `.github/workflows/deploy.yml` staat een workflow die bij elke push naar `main` bouwt en publiceert.
1. Push naar GitHub.
2. Repository › *Settings* › *Pages* › Source: **GitHub Actions**.
3. De app komt op `https://<gebruiker>.github.io/<repository>/`.

Dat werkt zonder extra instellingen, omdat de app relatieve paden (`base: './'`) en hash-routing (`#/kaas/…`) gebruikt.

## Wat zit erin

- **Kaasplank**: dicht fotoraster (3 per rij op de telefoon, tot 7 op een breed scherm) met score en huis; zoeken (ook op batchcode) en filteren op stijl, melkdier, land, kaasboer, score en leeftijd.
- **Ontdekken**: blader door ruim 2.700 kazen of door alle makers (schakelaar *Kazen | Makers*), zonder iets toe te voegen; zet kazen op je verlanglijst of tik op *Gekocht*. De lijst laadt vanzelf verder als je scrolt. Zoeken werkt ook op maker.
- **Kaasstress** ("Waar heb ik zin in?"): kies stap voor stap (hard of zacht, korst, dier, smaak uit je eigen proefnotities, land, streek, nieuw of bekend, AOP) en zie na elke keuze hoeveel kazen er overblijven. Vragen die niets meer onderscheiden worden overgeslagen. Logica en tests in `src/lib/mood.ts`.
- **Snel toevoegen** (de rode ＋): naam met autocomplete, batchcode, foto, kaasboer, leeftijd met een slider (1 week tot 5 jaar), rauw of gepasteuriseerd en wat je betaalde. Eén scherm, Opslaan in de duimzone.
- **Batchcode-geheugen**: typ je een code die je eerder invoerde, dan stelt de app die kaas en productiedatum voor. Een gedeelde database met codes van anderen vraagt een server; die komt later.
- **Huis**: een kaas op je plank is een kaas van één huis (maker of affineur), zoals een wijn van één domaine. Dezelfde kaas van een ander huis wordt een aparte kaas; op de kaaspagina zie je alle versies naast elkaar per huis en kaasboer, en in Jouw smaak je score per huis. Logica en tests in `src/lib/house.ts`.
- **Makers** (zoals de wijnhuizen bij Vivino): een makerpagina met plaats, website, bron, kaartlink, al zijn kazen en jouw gemiddelde voor dit huis. Een kaas uit de catalogus kan van één maker zijn (*Texelse schapenkaas* van Wezenspyk) en hoort dan bij een soort (*Texelse schapenkaas*), die laat zien wie hem maakt. Bij toevoegen stelt het huis-veld bekende makers voor en legt een vaste koppeling. Logica in `src/lib/makers.ts`.
- **Kaaspagina**: kenmerken, gemiddelde score, smaakprofiel, smaaknoten, proefmomenten, aankopen en foto's (kaas, etiket, korst). Onder *Over deze kaas* staan de inleiding van het Wikipedia-artikel, kenmerken uit Wikidata (soort, melk, herkomst, keurmerk, vorm, sinds wanneer) en links naar TasteAtlas, het EU-register en INAO, als die er zijn.
- **Proefmoment**: halve sterren, smaakprofiel-schuiven, smaaknoten in groepen, textuur, waarbij, met wie.
- **Leeftijd bij het eten**: exact (productiedatum) of afgeleid (opgegeven leeftijd + dagen sinds aankoop). Bij Goudse kaas en boerenkaas zie je ook de rijpingsklasse.
- **Kaasboeren**: bovenaan je eigen kaasboeren (waar je koopt, met favorieten), daaronder alle bekende kaasboeren en makers met een paar van hun kazen. Zoeken werkt op kaasboer, plaats én kaas: *Texelse* toont de Texelse kazen en wie ze maakt. Op een makerpagina met veel kazen zoek je binnen zijn kazen.
- **Verlanglijst**, **Jouw smaak** (statistieken, favoriete kaasboeren en top 10).
- **Stinkertje**: stuur iemand een kaastip met jouw score en notitie. Alles zit in de link, dus er is geen server nodig. De ontvanger zet de kaas met één tik op de eigen verlanglijst.
- **Back-up**: export en import als JSON, inclusief foto's. Importeren voegt samen (de nieuwste versie wint) en wist niets.

- **Gedeelde catalogus**: mis je een kaas of maker, of klopt er iets niet? Via *Vul aan* op een kaas- of makerpagina, *Kaas niet gevonden?* onder de lijst, of de kaart *Zet deze kaas in de catalogus* bij een eigen kaas stuur je een voorstel in, zonder account of e-mail. Een beheerder kijkt het na (*Instellingen → Nakijken*); daarna staat het bij iedereen in de catalogus, ook offline. Je scores en notities gaan nooit mee. Code in `src/lib/community/`, schema in `supabase/migrations/`.

## Gedeelde catalogus aanzetten (Supabase, gratis)

Zonder deze stappen verschijnen de knoppen voor aanvullen niet en werkt alles zoals voorheen.

1. Maak een gratis project op [supabase.com](https://supabase.com) en kies een regio in de EU (bijvoorbeeld Frankfurt).
2. **SQL Editor**: plak de inhoud van `supabase/migrations/20261205000000_gedeelde_catalogus.sql` en klik *Run*. Dat maakt de tabel met voorstellen, de controles (alleen bekende velden en waarden, hooguit 50 voorstellen per dag per toestel) en de toegangsregels: iedereen leest goedgekeurde voorstellen, iedereen met de app mag voorstellen doen, alleen beheerders keuren goed.
3. **Authentication → Sign In / Providers**: zet *Allow anonymous sign-ins* aan. Zo kan iemand voorstellen zonder e-mailadres.
4. **Authentication → URL Configuration**: zet *Site URL* op het adres van de app (bijvoorbeeld `https://<gebruiker>.github.io/a-point/`) en zet hetzelfde adres bij *Redirect URLs*.
5. **Authentication → Users → Add user**: maak een gebruiker met je eigen e-mailadres. Maak die beheerder in de SQL Editor:
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'jij@voorbeeld.nl';
   ```
6. Optioneel, handig in de geïnstalleerde app: **Authentication → Email Templates → Magic Link**, zet `{{ .Token }}` in de mail. Dan kun je de code intypen in plaats van op de link te tikken.
7. **Project Settings → API Keys**: kopieer de *Project URL* en de *anon*- of *publishable*-sleutel. Die sleutel is openbaar bedoeld; de toegangsregels in de database beschermen de gegevens.
8. **GitHub → je repository → Settings → Secrets and variables → Actions → Variables**: maak `SUPABASE_URL` en `SUPABASE_ANON_KEY` aan. Start daarna de deploy opnieuw (een push, of *Actions → Deploy naar GitHub Pages → Run workflow*). Lokaal zet je dezelfde waarden als `VITE_SUPABASE_URL` en `VITE_SUPABASE_ANON_KEY` in `.env.local`.

Nakijken doe je in de app via *Instellingen → Gedeelde catalogus → Nakijken*: log in met je e-mail, en neem voorstellen op of wijs ze af (met een reden die de inzender ziet). Proberen zonder Supabase kan met `VITE_COMMUNITY=lokaal npm run dev`: dan gebeurt alles in je eigen browser en ben jij beheerder.

Aanvullingen zijn vrij te gebruiken (CC0), net als Wikidata. Wie iets voorstelt is anoniem: de database bewaart alleen een willekeurig account-id, en dat is via de API voor niemand te lezen. Oude anonieme accounts kun je opruimen met `delete from auth.users where is_anonymous and created_at < now() - interval '90 days';`; goedgekeurde aanvullingen blijven dan staan.

## Aanpassen

| Wat | Waar |
|---|---|
| Grenzen van de rijpingsklassen | `src/config/ripeness.ts` (de gangbare grenzen; nog niet tegen de officiële tekst gecontroleerd) |
| Catalogus, handmatig (153 kazen, waaronder één grapje) | `src/data/catalog.json`. Velden die niet zeker zijn, zijn weggelaten. |
| Catalogus uit Wikidata (784 kazen, CC0) | `src/data/catalog-wikidata.json`. Verversen met `scripts/update-wikidata-catalog.sh`. Industriële kaas, smeerkaas en merknamen zijn eruit gefilterd. |
| Catalogus uit Wikipedia-lijsten (1.819 kazen) | `src/data/catalog-lists.json`, uit ruim dertig lijsten per land en melksoort (CC BY-SA; de app noemt bij elke kaas de lijst). Alleen feiten: naam, land, streek, melk, stijl, maker, keurmerk. Kazen die al in de catalogus staan, slaan we over. Opnieuw oogsten met de scripts in `scripts/lists/` (zie `build.py`); draai daarna in deze volgorde `scripts/build-makers.py`, `scripts/build-catalog-details.py` (vult ook stijl en melk aan uit Wikidata) en `scripts/build-catalog-images.py --aanvullen`. |
| Makers (174, waarvan 112 Nederlandse) | `src/data/makers.json`, opgebouwd met `scripts/build-makers.py` uit vier bronnen: handmatige Nederlandse makers met bron (`scripts/data/makers-nl.json`), kaasboerderijen uit OpenStreetMap (© OpenStreetMap-bijdragers, ODbL; `scripts/osm-kaasmakers.overpass`, provincie en plaats zo nodig via de PDOK Locatieserver met `scripts/osm-provincies.py`) makers uit de Wikipedia-lijsten, en de fabrikant volgens Wikidata (P176), die bekende kazen aan hun huis koppelt. |
| Kazen van makers (handmatig) | `src/data/catalog-makers.json`, gemaakt uit `scripts/data/makers-nl.json`. Onbekende velden blijven leeg; liever niets dan iets verkeerds. |
| Catalogusfoto's (892 kazen) | `src/data/catalog-images.json`: foto's van Wikimedia Commons met maker en licentie, die de app bij elke foto vermeldt. Opnieuw opbouwen met `scripts/wikidata-cheese-images.rq` en `scripts/build-catalog-images.py`; daarna vult `scripts/build-catalog-images-meer.py --zoeken` aan met de hoofdfoto van Wikipedia-artikelen in alle talen, de Commons-categorie van de kaas en een strenge zoekopdracht op Commons (alleen bestanden in een kaascategorie, met de kaasnaam in de bestandsnaam). Foto's van gebouwen, schilderijen, gerechten en logo's vallen af; met de hand afgekeurde bestanden staan in `AFGEKEURD`. Eenmaal bekeken foto's werken ook offline. |
| Extra kenmerken per kaas (2.698 kazen) | `src/data/catalog-details.json`, uit Wikidata (CC0). Opnieuw opbouwen met `scripts/wikidata-details-base.rq`, `scripts/wikidata-details-values.rq` en `scripts/build-catalog-details.py`. Handmatige kazen worden alleen gekoppeld als naam en land overeenkomen. Het bestand laadt pas als je een kaas opent. |
| Wikipedia-inleiding | Haalt de app online op uit de Wikipedia-samenvatting (CC BY-SA 4.0, met naamsvermelding en link onder de tekst) en bewaart hem daarna voor offline. Logica in `src/lib/details.ts`. |
| Smaaknoten, textuur, waarbij | `src/lib/labels.ts` |
| Kleuren en typografie | `@theme` in `src/index.css`: wit, Edammer-rood, Goudse-geel en Schibsted Grotesk (OFL, offline meegeleverd). Componenten gebruiken alleen die tokens. Zonder foto tekent `src/ui/CheeseArt.tsx` een punt kaas per stijl. |
| Kaasmerkcode → productiedatum | `src/decoders/index.ts`. Voeg per maker een decoder toe. Er staan bewust nog geen regels in. |

## Datamodel

`cheeses` → `purchases` (een stuk, met kaasboer, leeftijd en kaasmerk) → `tastings`. Daarnaast `shops`, `wishlist`, `userCatalog` (je eigen catalogus) en `photos` (blobs). Van de gedeelde catalogus bewaart de app `community` (goedgekeurde aanvullingen, voor offline) en `myContributions` (je eigen voorstellen en hun stand); die gaan niet mee in de back-up.

Elke rij heeft een UUID, `createdAt`, `updatedAt` en `deletedAt` (zacht verwijderen). Synchroniseren, bijvoorbeeld met Supabase, kan later met een simpele "laatste schrijver wint" op `updatedAt`.

## Stack

Vite, React, TypeScript, Tailwind CSS v4, Dexie (IndexedDB), vite-plugin-pwa (Workbox) en Vitest. Voor de gedeelde catalogus: Supabase (Postgres met row level security), aangesproken via de REST-API zonder extra bibliotheek, en PGlite om het schema te testen.
