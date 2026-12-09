import { useLiveQuery } from 'dexie-react-hooks';
import { alive, db } from '../db/db';
import type { Cheese } from '../db/types';
import { loadCatalog } from '../lib/catalog';
import { type CatalogImage, catalogImage, imageUrl } from '../lib/catalogImages';
import { useCoverPhoto, useObjectUrl } from '../lib/images';

/** Je kazen en de hele catalogus (ingebouwd, gedeeld en eigen), voor zoeken en voorstellen. */
export function useCatalogData() {
  return useLiveQuery(async () => ({ cheeses: alive(await db.cheeses.toArray()), catalog: await loadCatalog() }), []);
}

/** Je eigen omslagfoto, anders de catalogusfoto (die dan naamsvermelding nodig heeft). */
export function useCheeseImage(cheese: Cheese, large?: boolean): { src?: string; credit?: CatalogImage } {
  const cover = useCoverPhoto(cheese.id);
  const own = useObjectUrl(cover?.blob);
  if (own) return { src: own };
  const img = catalogImage(cheese.catalogId, cheese.name);
  return img ? { src: imageUrl(img, large ? 640 : 320), credit: img } : {};
}
