import overlay from '../data/catalog-gi.json';
import type { CatalogEntry } from '../db/types';

/**
 * Een laag over de ingebouwde catalogus, gebouwd door scripts/build-gi-catalog.py uit eAmbrosia, het register van
 * beschermde benamingen van de Europese Commissie: welke kazen BOB (AOP) of BGA (IGP) zijn, de beschermde kazen die
 * nog ontbraken, nette namen, en welke kazen dubbel stonden. Daarnaast zetten we elke kaas onder een echt land.
 */
interface Protection {
  bob?: boolean;
  bga?: boolean;
  /** Dossiernummer in eAmbrosia, zoals PDO-FR-0147. */
  nr?: string;
}
type Update = Protection & Partial<Pick<CatalogEntry, 'name' | 'country' | 'region' | 'milkAnimal' | 'style' | 'raw' | 'pdo'>>;
type New = Protection & Omit<CatalogEntry, 'pdo' | 'pgi' | 'gi'>;

const UPDATES = overlay.bijwerken as Record<string, Update>;
const NEW = overlay.nieuw as unknown as New[];
const MERGED: Record<string, string> = overlay.samen;
const GONE = new Set(overlay.weg);

/**
 * Landen zoals de bronnen ze noemen, maar die voor ons een streek, een oud rijk of een oude naam zijn. Zo staat elke kaas
 * onder één land in het landenfilter, en blijft de streek bewaard waar de kaas er nog geen had.
 */
const COUNTRY: Record<string, readonly [country: string, region?: string]> = {
  Engeland: ['Verenigd Koninkrijk', 'Engeland'],
  'Koninkrijk Engeland': ['Verenigd Koninkrijk', 'Engeland'],
  Schotland: ['Verenigd Koninkrijk', 'Schotland'],
  Wales: ['Verenigd Koninkrijk', 'Wales'],
  Québec: ['Canada', 'Québec'],
  Asturië: ['Spanje', 'Asturië'],
  Corsica: ['Frankrijk', 'Corsica'],
  Vlaanderen: ['België', 'Vlaanderen'],
  'Koninkrijk der Nederlanden': ['Nederland'],
  'Derde Tsjecho-Slowaakse Republiek': ['Tsjechië'],
  'Volksrepubliek China': ['China'],
  Eryuan: ['China', 'Yunnan'],
  'Tibetaanse Autonome Regio': ['China', 'Tibet'],
  'Portugees-Indië': ['India', 'West-Bengalen'],
  Sjirak: ['Armenië', 'Sjirak'],
  Korea: ['Zuid-Korea'],
  'Oude Rome': ['Italië'],
  Circassië: ['Rusland', 'Noord-Kaukasus'],
  Ossetië: ['Rusland', 'Noord-Ossetië'],
  Abchazië: ['Georgië', 'Abchazië'],
};
/** Kazen die een bron onder het verkeerde land zette. */
const ENTRY_COUNTRY: Record<string, readonly [country: string, region?: string]> = {
  'wd-q255819': ['Italië', 'Sardinië'], // casu marzu
};

function placeIn<T extends CatalogEntry>(e: T): T {
  const fix = ENTRY_COUNTRY[e.id] ?? (e.country ? COUNTRY[e.country] : undefined);
  if (!fix) return e;
  const [country, region] = fix;
  return { ...e, country, region: ENTRY_COUNTRY[e.id] ? (region ?? e.region) : (e.region ?? region) };
}

const INTO = new Map<string, string[]>();
for (const [old, kept] of Object.entries(MERGED)) INTO.set(kept, [...(INTO.get(kept) ?? []), old]);

/** Het id dat blijft als een kaas dubbel in de catalogus stond; oude links, recensies en kazen op je plank werken zo door. */
export function canonicalId(id: string): string {
  return MERGED[id] ?? id;
}

/** De ids die in dit id zijn opgegaan (voor hun foto of extra kenmerken). */
export function mergedInto(id: string): readonly string[] {
  return INTO.get(id) ?? [];
}

function protect<T extends CatalogEntry>(e: T, { bob, bga, nr }: Protection): T {
  if (bob) return { ...e, pdo: true, gi: nr };
  // Een BGA is geen BOB, ook als een bron dat dacht.
  if (bga) return { ...e, pdo: false, pgi: true, gi: nr };
  return e;
}

export function applyOverlay(entries: CatalogEntry[]): CatalogEntry[] {
  const kept = entries
    .filter((e) => !MERGED[e.id] && !GONE.has(e.id))
    .map((e) => {
      const u = UPDATES[e.id];
      if (!u) return placeIn(e);
      const { bob, bga, nr, ...fields } = u;
      return placeIn(protect({ ...e, ...fields }, { bob, bga, nr }));
    });
  const added = NEW.map(({ bob, bga, nr, ...e }) => placeIn(protect(e as CatalogEntry, { bob, bga, nr })));
  return [...kept, ...added];
}
