/** Versie en wijzigingen, voor Instellingen, de pagina Over en de melding na een update. */
export const VERSION = __APP_VERSION__;
export const COMMIT = __APP_COMMIT__;

export interface Release {
  version: string;
  date: string;
  items: string[];
}

/**
 * Nieuwste eerst. Bij een nieuwe versie: verhoog `version` in package.json en zet hier bovenaan wat gebruikers merken.
 * Een test bewaakt dat de bovenste versie gelijk is aan die in package.json.
 */
export const CHANGELOG: Release[] = [
  {
    version: '0.11.0',
    date: '2026-12-09',
    items: [
      'Je kaasplank in je account: log in met Google en je kazen, proefnotities, aankopen, verlanglijst en foto’s staan op al je apparaten. Niets meer kwijt als je telefoon stukgaat.',
      'Proevers staat nu vooraan, met een eigen plek in de tabbalk: onder Volgend de nieuwste recensies van wie je volgt, onder Alle proevers iedereen, ook wie nog niets deelde. Liever niet in die lijst? Zet het uit onder Account. Kaasboeren vind je op de telefoon als tab op de kaasplank.',
      'De rode plus is nu Nieuwe proefnotitie: kies de kaas en proef meteen. Aankoopgegevens zijn vrijwillig.',
      'Kaasmakers kies je uit de lijst. Staat hij er niet tussen, stel hem dan voor; een beheerder kijkt ernaar.',
      'Ruim 2.100 kaasmakers in plaats van 218: erkende kaasboerderijen en kaasmakerijen uit de officiële registers van zuivelbedrijven, in Nederland van het COKZ en in de rest van de EU uit TRACES van de Europese Commissie. Filter op land en regio onder Kaasboeren.',
      'Een kaas van je plank halen gaat met de prullenbak op de kaaspagina, of meerdere tegelijk met Kiezen.',
      'Kaasstress staat nu bovenaan je Verlanglijst, en een stinkertje stuur je onder je eigen weergavenaam.',
      'Voelt meer als een app: niet meer zijwaarts schuiven of per ongeluk inzoomen. Instellingen zijn opgeruimd.',
    ],
  },
  {
    version: '0.10.0',
    date: '2026-12-09',
    items: [
      'Recensies: op elke kaaspagina zie je wat anderen ervan vinden, met hun sterren, notities en wat ze erbij dronken.',
      'Log in met Google, kies een weergavenaam en deel je proefmomenten, per proefmoment. Met wie je at en waar je kocht blijven privé.',
      'Tik op een proever om te zien wat die nog meer proefde.',
      'Bij een proefmoment kun je nu invullen wat je erbij dronk.',
      'Catalogusfoto’s laden weer: Wikimedia levert ze tegenwoordig vanaf een andere server, en die werd tegengehouden.',
    ],
  },
  {
    version: '0.9.0',
    date: '2026-12-09',
    items: [
      'Schermen laden pas als je ze opent, en na een update haalt de app alleen op wat veranderd is.',
      'Gaat er iets mis, dan zie je een foutscherm met een knop om opnieuw te laden of eerst een back-up te maken.',
      'Nieuw: Over à point, met bronnen en licenties en een privacyverklaring.',
      'Je ziet de versie in Instellingen, en na een update wat er nieuw is.',
      'Een gedeeld stinkertje toont nu een voorbeeld met plaatje in je berichtenapp.',
      'Nettere naamsvermelding bij catalogusfoto’s.',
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
