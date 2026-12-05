# à point

Een persoonlijke kaasplank voor speciaalkazen: Vivino, maar dan voor kaas. Je legt bij de kaasboer in een paar tikken een kaas vast (naam met autocomplete, kaasboer, opgegeven leeftijd en een foto). Later voeg je proefmomenten met sterren toe, en de app laat zien hoe oud de kaas was toen je hem at.

Mobile-first PWA: je zet hem op je beginscherm en hij werkt zonder internet. Alle data staat lokaal in IndexedDB. Er is geen backend en er zijn geen accounts.

## Lokaal draaien

Je hebt Node 20 of nieuwer nodig.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests voor de leeftijdsberekening en stinkertjes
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
- **Kaasboeren** (met favorieten), **Verlanglijst**, **Jouw smaak** (statistieken, favoriete kaasboeren en top 10).
- **Stinkertje**: stuur iemand een kaastip met jouw score en notitie. Alles zit in de link, dus er is geen server nodig. De ontvanger zet de kaas met één tik op de eigen verlanglijst.
- **Back-up**: export en import als JSON, inclusief foto's. Importeren voegt samen (de nieuwste versie wint) en wist niets.

## Aanpassen

| Wat | Waar |
|---|---|
| Grenzen van de rijpingsklassen | `src/config/ripeness.ts` (de gangbare grenzen; nog niet tegen de officiële tekst gecontroleerd) |
| Catalogus, handmatig (153 kazen, waaronder één grapje) | `src/data/catalog.json`. Velden die niet zeker zijn, zijn weggelaten. |
| Catalogus uit Wikidata (784 kazen, CC0) | `src/data/catalog-wikidata.json`. Verversen met `scripts/update-wikidata-catalog.sh`. Industriële kaas, smeerkaas en merknamen zijn eruit gefilterd. |
| Catalogus uit Wikipedia-lijsten (1.819 kazen) | `src/data/catalog-lists.json`, uit ruim dertig lijsten per land en melksoort (CC BY-SA; de app noemt bij elke kaas de lijst). Alleen feiten: naam, land, streek, melk, stijl, maker, keurmerk. Kazen die al in de catalogus staan, slaan we over. Opnieuw oogsten met de scripts in `scripts/lists/` (zie `build.py`); draai daarna in deze volgorde `scripts/build-makers.py`, `scripts/build-catalog-details.py` (vult ook stijl en melk aan uit Wikidata) en `scripts/build-catalog-images.py --aanvullen`. |
| Makers (166, waarvan 112 Nederlandse) | `src/data/makers.json`, opgebouwd met `scripts/build-makers.py` uit drie bronnen: handmatige Nederlandse makers met bron (`scripts/data/makers-nl.json`), kaasboerderijen uit OpenStreetMap (© OpenStreetMap-bijdragers, ODbL; `scripts/osm-kaasmakers.overpass`, provincie en plaats zo nodig via de PDOK Locatieserver met `scripts/osm-provincies.py`) en makers uit de Wikipedia-lijsten. |
| Kazen van makers (handmatig) | `src/data/catalog-makers.json`, gemaakt uit `scripts/data/makers-nl.json`. Onbekende velden blijven leeg; liever niets dan iets verkeerds. |
| Catalogusfoto's (667 kazen) | `src/data/catalog-images.json`: foto's van Wikimedia Commons met maker en licentie, die de app bij elke foto vermeldt. Opnieuw opbouwen met `scripts/wikidata-cheese-images.rq` en `scripts/build-catalog-images.py`. Eenmaal bekeken foto's werken ook offline. |
| Extra kenmerken per kaas (2.698 kazen) | `src/data/catalog-details.json`, uit Wikidata (CC0). Opnieuw opbouwen met `scripts/wikidata-details-base.rq`, `scripts/wikidata-details-values.rq` en `scripts/build-catalog-details.py`. Handmatige kazen worden alleen gekoppeld als naam en land overeenkomen. Het bestand laadt pas als je een kaas opent. |
| Wikipedia-inleiding | Haalt de app online op uit de Wikipedia-samenvatting (CC BY-SA 4.0, met naamsvermelding en link onder de tekst) en bewaart hem daarna voor offline. Logica in `src/lib/details.ts`. |
| Smaaknoten, textuur, waarbij | `src/lib/labels.ts` |
| Kleuren en typografie | `@theme` in `src/index.css`: wit, Edammer-rood, Goudse-geel en Schibsted Grotesk (OFL, offline meegeleverd). Componenten gebruiken alleen die tokens. Zonder foto tekent `src/ui/CheeseArt.tsx` een punt kaas per stijl. |
| Kaasmerkcode → productiedatum | `src/decoders/index.ts`. Voeg per maker een decoder toe. Er staan bewust nog geen regels in. |

## Datamodel

`cheeses` → `purchases` (een stuk, met kaasboer, leeftijd en kaasmerk) → `tastings`. Daarnaast `shops`, `wishlist`, `userCatalog` (je eigen catalogus) en `photos` (blobs).

Elke rij heeft een UUID, `createdAt`, `updatedAt` en `deletedAt` (zacht verwijderen). Synchroniseren, bijvoorbeeld met Supabase, kan later met een simpele "laatste schrijver wint" op `updatedAt`.

## Stack

Vite, React, TypeScript, Tailwind CSS v4, Dexie (IndexedDB), vite-plugin-pwa (Workbox) en Vitest.
