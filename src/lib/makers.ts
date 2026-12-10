import makersData from '../data/makers.json';
import type { CatalogEntry, Cheese, Maker } from '../db/types';
import { t } from '../i18n';
import { normalize } from './format';

/**
 * De ingebouwde makers (scripts/build-makers.py): handmatig met bron, uit OpenStreetMap, het COKZ-register, Wikipedia-lijsten
 * en Wikidata. Die zitten in de catalogus die de app meteen laadt.
 */
export const BASE_MAKERS = makersData as Maker[];

let allBuiltIn: Promise<Maker[]> | undefined;
/**
 * Alle ingebouwde makers: BASE_MAKERS plus de kaasmakers uit de EU-lijsten van erkende zuivelbedrijven (TRACES). Dat zijn
 * er bijna 2.000; die staan in een eigen bestand dat pas wordt opgehaald als iets de makers nodig heeft (loadCatalog()).
 * De eigen lijst gaat voor: bij dezelfde naam wint een maker uit BASE_MAKERS.
 */
export function loadBuiltInMakers(): Promise<Maker[]> {
  allBuiltIn ??= import('../data/makers-eu.json').then(
    (m) => [...BASE_MAKERS, ...(m.default as Maker[])],
    // Offline zonder dat bestand in de cache: dan alleen de eigen lijst, en de volgende keer opnieuw proberen.
    () => {
      allBuiltIn = undefined;
      return BASE_MAKERS;
    },
  );
  return allBuiltIn;
}

/** Alle makers, met die uit de gedeelde catalogus erbij zodra loadCatalog() die heeft samengevoegd. */
export let MAKERS = BASE_MAKERS;

let byId = new Map<string, Maker>();
/** Catalogus-kazen die in de catalogus zonder maker staan maar wel bij een maker horen (bv. Remeker). */
let catMaker = new Map<string, string>();
let byKey = new Map<string, Maker>();

function index(list: Maker[]) {
  byId = new Map(list.map((m) => [m.id, m]));
  catMaker = new Map(list.flatMap((m) => (m.cat ?? []).map((id) => [id, m.id] as const)));
  // Bij dezelfde naam wint de eerste: ingebouwd (handmatig voorop) gaat voor de gedeelde catalogus.
  byKey = new Map();
  for (const m of list) if (!byKey.has(makerKey(m.name))) byKey.set(makerKey(m.name), m);
}

/** Vervangt de makerslijst (ingebouwd plus gedeelde catalogus); zie loadCatalog(). */
export function setMakers(list: Maker[]): void {
  if (list === MAKERS) return;
  MAKERS = list;
  index(list);
}

// Bij het vergelijken van namen tellen "kaasboerderij", "farmhouse cheese" en dergelijke niet mee.
const GENERIC = /\b(kaasboerderij|kaasmakerij|geitenkaasboerderij|zuivelboerderij|boerderij|kaas|cheese|farmhouse|farm|dairy|creamery|company|co|products|natural|organic|the|de|het)\b/g;
export function makerKey(name: string): string {
  const n = normalize(name).replace(/[^a-z0-9]+/g, ' ').trim();
  return n.replace(GENERIC, ' ').replace(/\s+/g, ' ').trim() || n;
}
index(BASE_MAKERS);

export function makerById(id?: string): Maker | undefined {
  return id ? byId.get(id) : undefined;
}

/** De maker van een catalogus-kaas, als die bekend is. */
export function makerOfEntry(e: Pick<CatalogEntry, 'id' | 'makerId'>): Maker | undefined {
  return makerById(e.makerId ?? catMaker.get(e.id));
}

/** Zoekt een bekende maker bij een ingetypte naam ("Captein" vindt "Kaasboerderij Captein"). */
export function findMaker(name?: string): Maker | undefined {
  if (!name?.trim()) return undefined;
  return byKey.get(makerKey(name));
}

/** De maker van een kaas op je plank: eerst de vaste koppeling, dan de naam, dan de catalogus. */
export function makerOfCheese(c: Pick<Cheese, 'makerId' | 'maker' | 'affineur' | 'catalogId'>): Maker | undefined {
  return makerById(c.makerId) ?? findMaker(c.maker) ?? findMaker(c.affineur) ?? (c.catalogId ? makerById(catMaker.get(c.catalogId)) : undefined);
}

export const KIND_LABEL: Record<NonNullable<Maker['kind']>, string> = {
  get boerderij() { return t('Kaasboerderij'); },
  get kaasmakerij() { return t('Kaasmakerij'); },
  get affineur() { return t('Affineur'); },
  get zuivelbedrijf() { return t('Zuivelbedrijf'); },
};

/** "Lunteren, Gelderland" of "Ierland"; het land alleen buiten Nederland of als er verder niets is. */
export function makerPlace(m: Maker): string {
  const parts = [m.place, m.region].filter(Boolean) as string[];
  if (m.country && (m.country !== 'Nederland' || parts.length === 0)) parts.push(t(m.country));
  return [...new Set(parts)].join(', ');
}

/** Alle catalogus-kazen van een maker. */
export function cheesesOfMaker(id: string, catalog: CatalogEntry[]): CatalogEntry[] {
  return catalog.filter((e) => makerOfEntry(e)?.id === id);
}

/** De versies van een soort bij verschillende makers (bv. Texelse schapenkaas van Wezenspyk en van De Waddel). */
export function versionsOfSoort(soortId: string, catalog: CatalogEntry[]): CatalogEntry[] {
  return catalog.filter((e) => e.soort === soortId);
}
