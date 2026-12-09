import overlay from '../data/catalog-gi.json';
import type { CatalogEntry } from '../db/types';

/**
 * Een laag over de ingebouwde catalogus, gebouwd door scripts/build-gi-catalog.py uit eAmbrosia, het register van
 * beschermde benamingen van de Europese Commissie: welke kazen BOB (AOP) of BGA (IGP) zijn, de beschermde kazen die
 * nog ontbraken, nette namen, en welke kazen dubbel stonden.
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
      if (!u) return e;
      const { bob, bga, nr, ...fields } = u;
      return protect({ ...e, ...fields }, { bob, bga, nr });
    });
  const added = NEW.map(({ bob, bga, nr, ...e }) => protect(e as CatalogEntry, { bob, bga, nr }));
  return [...kept, ...added];
}
