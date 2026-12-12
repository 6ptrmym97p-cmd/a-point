import type { CatalogEntry } from '../db/types';
import { catalogImage } from './catalogImages';
import { catalogRank } from './rank';
import { compareNl, normalize } from './format';

type Traits = Pick<CatalogEntry, 'style' | 'rind' | 'milkAnimal' | 'country' | 'region' | 'pdo'> & { id?: string; name?: string };

const SOFT = new Set(['zacht', 'vers']);

/** Hoe goed twee kazen op elkaar lijken: soort weegt het zwaarst (met dezelfde korst nog iets meer), dan melkdier en streek. */
export function similarity(a: Traits, b: Traits): number {
  let score = 0;
  if (a.style && b.style) {
    if (a.style === b.style) score += 3;
    else if (SOFT.has(a.style) && SOFT.has(b.style)) score += 1;
  }
  if (a.rind && a.rind === b.rind && a.rind !== 'geen') score += 1;
  if (a.milkAnimal && a.milkAnimal === b.milkAnimal) score += 2;
  if (a.region && a.region === b.region) score += 2;
  else if (a.country && a.country === b.country) score += 1;
  if (a.pdo && b.pdo) score += 0.5;
  return score;
}

/** Kazen die erop lijken; alleen met genoeg overeenkomst (minstens stijl, of dier plus land). */
export function similarCheeses(base: Traits, catalog: CatalogEntry[], limit = 8): CatalogEntry[] {
  const self = base.name && normalize(base.name);
  return catalog
    .filter((e) => e.id !== base.id && normalize(e.name) !== self)
    .map((e) => ({ e, score: similarity(base, e) }))
    .filter((x) => x.score >= 3)
    .sort(
      (x, y) =>
        y.score - x.score ||
        catalogRank(x.e.id) - catalogRank(y.e.id) ||
        Number(!catalogImage(x.e.id)) - Number(!catalogImage(y.e.id)) ||
        compareNl(x.e.name, y.e.name),
    )
    .slice(0, limit)
    .map((x) => x.e);
}
