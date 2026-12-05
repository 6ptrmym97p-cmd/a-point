import curated from '../data/catalog.json';
import lists from '../data/catalog-lists.json';
import makerCheeses from '../data/catalog-makers.json';
import wikidata from '../data/catalog-wikidata.json';
import { alive, create, db, save } from '../db/db';
import type { CatalogEntry, Cheese } from '../db/types';
import { normalize } from './format';
import { makerOfEntry } from './makers';

/** Eerst de handmatig gecontroleerde lijst en de kazen van bekende makers, dan Wikidata, dan de Wikipedia-lijsten. */
export const BUILT_IN = [...curated, ...makerCheeses, ...wikidata, ...lists] as CatalogEntry[];

/** Eigen catalogusitems krijgen het voorvoegsel 'u:' zodat ze nooit botsen met de startcatalogus. */
const USER_PREFIX = 'u:';

export type Suggestion =
  | { kind: 'cheese'; cheese: Cheese }
  | { kind: 'catalog'; entry: CatalogEntry; own: boolean };

export async function loadCatalog(): Promise<CatalogEntry[]> {
  const user = alive(await db.userCatalog.toArray()).map(({ id, createdAt: _c, updatedAt: _u, deletedAt: _d, ...rest }) => ({
    ...rest,
    id: USER_PREFIX + id,
  }));
  return [...user, ...BUILT_IN];
}

function score(name: string, q: string): number {
  const n = normalize(name);
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  if (n.split(/[\s'’-]+/).some((w) => w.startsWith(q))) return 2;
  if (n.includes(q)) return 3;
  return -1;
}

/** Eerst kazen die al op je plank liggen, dan je eigen catalogus, dan de startcatalogus. */
export function suggest(query: string, cheeses: Cheese[], catalog: CatalogEntry[], limit = 8): Suggestion[] {
  const q = normalize(query);
  if (!q) return [];
  const own = cheeses
    .map((c) => ({ s: score(`${c.name} ${c.maker ?? ''}`, q), c }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s)
    .map((x): Suggestion => ({ kind: 'cheese', cheese: x.c }));
  const cat = catalog
    .map((e) => ({ s: score(e.name, q), e }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.e.name.localeCompare(b.e.name, 'nl'))
    .map((x): Suggestion => ({ kind: 'catalog', entry: x.e, own: x.e.id.startsWith(USER_PREFIX) }));
  return [...own, ...cat].slice(0, limit);
}

export function fromCatalog(e: CatalogEntry): Partial<Cheese> {
  const { id, name, country, region, milkAnimal, style, pdo, isGouda, raw } = e;
  const maker = makerOfEntry(e);
  return {
    catalogId: id,
    name,
    country,
    region,
    milkAnimal,
    style,
    pdo,
    isGouda,
    ...(raw ? { milkTreatment: 'rauw' as const } : {}),
    ...(maker ? { maker: maker.name, makerId: maker.id } : {}),
  };
}

/** Een nieuwe kaas die niet in de catalogus stond, komt in je eigen catalogus. */
export async function addToUserCatalog(c: Cheese): Promise<string> {
  const entry = await create(db.userCatalog, {
    name: c.name,
    country: c.country,
    region: c.region,
    milkAnimal: c.milkAnimal,
    style: c.style,
    pdo: c.pdo,
    isGouda: c.isGouda,
  });
  return USER_PREFIX + entry.id;
}

/** Houdt je eigen catalogusitem gelijk met de kaas waar het uit ontstond. */
export async function syncUserCatalog(c: Cheese): Promise<void> {
  if (!c.catalogId?.startsWith(USER_PREFIX)) return;
  const entry = await db.userCatalog.get(c.catalogId.slice(USER_PREFIX.length));
  if (!entry) return;
  const { name, country, region, milkAnimal, style, pdo, isGouda } = c;
  await save(db.userCatalog, { ...entry, name, country, region, milkAnimal, style, pdo, isGouda });
}
