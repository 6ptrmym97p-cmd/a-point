/** Versie en wijzigingen, voor Profiel, de pagina Over en de melding na een update. */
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
    version: '0.12.0',
    date: '2026-12-10',
    items: [
      'Een nieuw gezicht: een eigen logo (een à met een kaaspuntje als accent) en vijf vaste plekken: Ontdekken, Proevers, de rode plus voor een nieuwe proefnotitie, Mijn kazen en Profiel.',
      'Ontdekken: zoek in alle kazen en makers, zie wat proevers net proefden, welke kazen het best beoordeeld zijn en wat deze maand populair is. Elke kaas toont de gemiddelde score van alle proevers.',
      'Proevers: volg andere kaasliefhebbers. Onder Volgend de recensies van wie je volgt, onder Iedereen alle nieuwe recensies en onder Proevers iedereen die zichtbaar wil zijn.',
      'Proost op een recensie die je goed vindt. Hoeveel proosts een recensie kreeg ziet iedereen, wie er proostte niet.',
      'Je kaasplank staat in je account: log in met Google en je kazen, proefnotities, aankopen, verlanglijst, kaasboeren en foto’s staan op al je apparaten. Log je uit, dan gaat hij van het apparaat af.',
      'Profiel is je eigen proeverspagina, met je recensies, volgers en wie je volgt. Daaronder Jouw smaak en Account en privacy.',
      'Ruim 2.400 kaasmakers uit 36 landen: erkende kaasboerderijen, kaasmakerijen en affineurs uit de officiële registers van zuivelbedrijven, van het COKZ in Nederland en van de Europese Commissie (TRACES) voor de rest van Europa, het Verenigd Koninkrijk, de Verenigde Staten, Canada en meer. Filter op land en regio onder Ontdekken › Makers.',
      'Op elke kaaspagina zie je wat proevers proeven: de smaaknoten die het vaakst terugkomen, en waar ze de kaas bij aten en wat ze erbij dronken.',
      'Beschermde kazen uit het officiële EU-register: 36 nieuwe, zoals Kaffeost, Liptovská bryndza en White Stilton, en bij ruim 270 kazen hun AOP (BOB) of IGP (BGA). Filter onder Ontdekken op Beschermd of op land.',
      'Ruim 3.000 kazen uit 90 landen: 280 kazen erbij uit Wikidata, zoals Wigmore, Mycella, Queso de Urriellu en Dali ni Horbo uit Indonesië, en 88 nieuwe foto’s.',
      'Een opgeruimde catalogus: kazen die dubbel stonden zijn samengevoegd, rommelige namen zijn netjes en elke kaas staat onder een echt land (Engelse en Schotse kazen onder het Verenigd Koninkrijk, die uit Québec onder Canada).',
      'De rode plus is Nieuwe proefnotitie: kies de kaas en proef meteen; aankoopgegevens zijn vrijwillig. Kaasmakers kies je uit de lijst, en staat hij er niet tussen, dan stel je hem voor.',
      'Een kaas van je plank halen gaat met de prullenbak op de kaaspagina, of meerdere tegelijk met Kiezen. Een stinkertje stuur je onder je eigen weergavenaam.',
      'Voelt meer als een app: niet meer zijwaarts schuiven of per ongeluk inzoomen.',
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
