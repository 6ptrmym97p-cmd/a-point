import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { alive, db } from '../db/db';
import type { Cheese } from '../db/types';
import { loadCatalog } from '../lib/catalog';
import { type CatalogImage, catalogImage, imageUrl } from '../lib/catalogImages';
import { useCoverPhoto, useObjectUrl } from '../lib/images';

/** Je kazen en de hele catalogus (ingebouwd, gedeeld en eigen), voor zoeken en voorstellen. */
export function useCatalogData() {
  return useLiveQuery(async () => ({ cheeses: alive(await db.cheeses.toArray()), catalog: await loadCatalog() }), []);
}

/**
 * Laadt de volledige makerslijst (de makers uit de EU-lijsten staan in een los bestand, zie loadBuiltInMakers()) en de
 * aanvullingen uit de gedeelde catalogus, en tekent daarna opnieuw. Voor schermen die makers opzoeken zonder de catalogus.
 */
export function useAllMakers(): void {
  const [, setLoaded] = useState(0);
  useEffect(() => {
    let live = true;
    loadCatalog().then(() => live && setLoaded((n) => n + 1));
    return () => {
      live = false;
    };
  }, []);
}

/** Je eigen omslagfoto, anders de catalogusfoto (die dan naamsvermelding nodig heeft). */
export function useCheeseImage(cheese: Cheese, large?: boolean): { src?: string; credit?: CatalogImage } {
  const cover = useCoverPhoto(cheese.id);
  const own = useObjectUrl(cover?.blob);
  if (own) return { src: own };
  const img = catalogImage(cheese.catalogId, cheese.name);
  return img ? { src: imageUrl(img, large ? 640 : 320), credit: img } : {};
}
