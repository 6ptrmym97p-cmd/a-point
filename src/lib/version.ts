import { lang } from '../i18n';

/** Versie en wijzigingen, voor Profiel, de pagina Over en de melding na een update. */
export const VERSION = __APP_VERSION__;
export const COMMIT = __APP_COMMIT__;

export interface Release {
  version: string;
  date: string;
  items: string[];
  /** Dezelfde punten in het Engels, in dezelfde volgorde. */
  en?: string[];
}

/** De punten van een versie in de taal van de app. */
export const releaseItems = (r: Release) => (lang === 'en' && r.en ? r.en : r.items);

/**
 * Nieuwste eerst. Bij een nieuwe versie: verhoog `version` in package.json en zet hier bovenaan wat gebruikers merken, kort,
 * in het Nederlands en het Engels. Een test bewaakt dat de bovenste versie gelijk is aan die in package.json.
 */
export const CHANGELOG: Release[] = [
  {
    version: '0.16.0',
    date: '2026-12-12',
    items: ['Overal in de app een cheesy grapje: bij het opslaan en delen van een proefnotitie, bij Kaasstress, als je uitlogt of niets kunt vinden, en nog veel meer.'],
    en: ['Cheesy jokes all over the app: when you save or share a tasting note, on Cheese stress, when you sign out or can’t find anything, and plenty more.'],
  },
  {
    version: '0.15.0',
    date: '2026-12-12',
    items: [
      'Alle kazen opnieuw ingedeeld en met de hand nagelopen: nieuwe soorten als pasta filata, pekelkaas en weikaas.',
      'Nieuw: de korst. Witte schimmel, gewassen, natuurlijk of met een laagje was, op de kaaspagina en als filter.',
      'Ontdekken filtert ook op rauwe melk en op kazen die je nog niet hebt geproefd.',
      '143 dubbele kazen samengevoegd en 50 dingen die geen kaas zijn weggehaald.',
      'Kaasstress vraagt bij zachte kaas naar de korst, en kent nu ook ‘iets anders’.',
    ],
    en: [
      'Every cheese reclassified and checked by hand, with new types such as pasta filata, brined and whey cheese.',
      'New: the rind. Bloomy, washed, natural or waxed, on the cheese page and as a filter.',
      'Discover also filters on raw milk and on cheeses you haven’t tasted yet.',
      '143 duplicate cheeses merged and 50 things that aren’t cheese removed.',
      'Cheese stress asks about the rind for soft cheese, and now also knows ‘something else’.',
    ],
  },
  {
    version: '0.14.0',
    date: '2026-12-11',
    items: [
      'Ontdekken is rustiger: zoeken bovenaan, filters achter één knop.',
      'Kaaspagina’s zonder dubbele informatie, en feiten netjes in een tabel.',
      'Een proefnotitie is korter: kaasboer, prijs en foto voeg je toe als je wilt.',
      'Profiel en Account als overzichtelijke lijsten, met schakelaars voor je privacy.',
      'Verwijderen en melden vraagt de app zelf, niet meer met een grijs venster van de browser.',
      'Alle teksten nagelopen, in het Nederlands en het Engels.',
    ],
    en: [
      'Discover is calmer: search at the top, filters behind one button.',
      'Cheese pages without repeated details, with the facts in a tidy table.',
      'A tasting note is shorter: add the shop, price and photo only if you want.',
      'Profile and Account as clear lists, with switches for your privacy.',
      'Deleting and reporting are confirmed in the app itself, no longer in a grey browser window.',
      'Every text checked, in Dutch and English.',
    ],
  },
  {
    version: '0.13.1',
    date: '2026-12-10',
    items: ['Een kaas of maker voorstellen kan alleen nog als je bent ingelogd.'],
    en: ['Suggesting a cheese or maker now requires signing in.'],
  },
  {
    version: '0.13.0',
    date: '2026-12-10',
    items: [
      'Proost heet nu “Zo, dat ziet er stinkerig uit zeg!”, en de schrijver krijgt er een melding van.',
      'à point in het Engels: kies de taal onder Profiel of met de knop bovenaan.',
      'Kortere teksten in de hele app.',
      'Nieuwe versies komen sneller binnen, ook in Safari.',
    ],
    en: [
      'Cheers is now “Well, that looks stinky!”, and the author gets a notification.',
      'à point in English: choose the language under Profile or with the button at the top.',
      'Shorter texts throughout the app.',
      'New versions arrive faster, also in Safari.',
    ],
  },
  {
    version: '0.12.0',
    date: '2026-12-10',
    items: [
      'Een nieuw gezicht: eigen logo en vijf vaste plekken: Ontdekken, Proevers, Nieuwe proefnotitie, Mijn kazen en Profiel.',
      'Ontdekken: zoek in alle kazen en makers, zie wat proevers net proefden en wat het best beoordeeld is.',
      'Proevers: volg andere kaasliefhebbers en proost op recensies.',
      'Je kaasplank staat in je account en is op al je apparaten.',
      'Ruim 2.400 kaasmakers uit 36 landen, uit de officiële registers van zuivelbedrijven.',
      'Op elke kaaspagina: welke smaaknoten proevers het vaakst noemen en wat ze erbij aten en dronken.',
      'Beschermde kazen uit het EU-register: 36 nieuwe en bij ruim 270 kazen hun AOP of IGP.',
      'Ruim 3.000 kazen uit 90 landen, met 88 nieuwe foto’s.',
      'Een opgeruimde catalogus: geen dubbele kazen meer en elke kaas onder een echt land.',
    ],
    en: [
      'A new look: our own logo and five fixed places: Discover, Tasters, New tasting note, My cheeses and Profile.',
      'Discover: search all cheeses and makers, see what tasters just tried and what is rated best.',
      'Tasters: follow other cheese lovers and raise a glass to reviews.',
      'Your cheese board lives in your account and is on all your devices.',
      'Over 2,400 cheesemakers from 36 countries, from the official registers of dairy establishments.',
      'On every cheese page: the tasting notes tasters mention most and what they ate and drank with it.',
      'Protected cheeses from the EU register: 36 new ones, and the PDO or PGI for over 270 cheeses.',
      'Over 3,000 cheeses from 90 countries, with 88 new photos.',
      'A tidier catalogue: no more duplicate cheeses and every cheese under a real country.',
    ],
  },
  {
    version: '0.10.0',
    date: '2026-12-09',
    items: [
      'Recensies: zie op elke kaaspagina wat anderen ervan vinden.',
      'Log in met Google, kies een weergavenaam en deel je proefmomenten.',
      'Tik op een proever om te zien wat die nog meer proefde.',
      'Vul bij een proefmoment in wat je erbij dronk.',
      'Catalogusfoto’s laden weer.',
    ],
    en: [
      'Reviews: see on every cheese page what others think of it.',
      'Sign in with Google, choose a display name and share your tastings.',
      'Tap a taster to see what else they tried.',
      'Add what you drank to a tasting.',
      'Catalogue photos load again.',
    ],
  },
  {
    version: '0.9.0',
    date: '2026-12-09',
    items: [
      'Sneller laden, ook na een update.',
      'Gaat er iets mis, dan kun je opnieuw laden of eerst een back-up maken.',
      'Nieuw: Over à point, met bronnen en licenties en een privacyverklaring.',
      'Je ziet de versie onder Profiel, en na een update wat er nieuw is.',
      'Een gedeeld stinkertje toont een voorbeeld met plaatje.',
      'Nettere naamsvermelding bij catalogusfoto’s.',
    ],
    en: [
      'Faster loading, also after an update.',
      'If something goes wrong, you can reload or make a backup first.',
      'New: About à point, with sources and licences and a privacy statement.',
      'See the version under Profile, and what is new after an update.',
      'A shared stinker shows a preview with a picture.',
      'Tidier credits for catalogue photos.',
    ],
  },
  {
    version: '0.8.0',
    date: '2026-12-06',
    items: [
      'Gedeelde catalogus: vul kazen en makers aan; na nakijken ziet iedereen ze.',
      'Kaasboeren-tab met alle bekende kaasboeren en makers.',
      'Ruim 2.700 kazen in de catalogus, waarvan 892 met foto.',
    ],
    en: [
      'Shared catalogue: add cheeses and makers; after review everyone sees them.',
      'Cheese shops tab with all known cheese shops and makers.',
      'Over 2,700 cheeses in the catalogue, 892 of them with a photo.',
    ],
  },
];

/** -1, 0 of 1, zoals bij sorteren: '0.10.0' komt na '0.9.0'. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

/** Wat er nieuw is sinds de laatst geziene versie, tot en met de huidige. */
export function unseenReleases(lastSeen: string, current: string = VERSION, log: Release[] = CHANGELOG): Release[] {
  return log.filter((r) => compareVersions(r.version, lastSeen) > 0 && compareVersions(r.version, current) <= 0);
}
