import curated from '../data/catalog.json';
import images from '../data/catalog-images.json';
import wikidata from '../data/catalog-wikidata.json';
import wikidataMore from '../data/catalog-wikidata-meer.json';
import { mergedInto } from './catalogOverlay';
import { normalize } from './format';

/** Foto van Wikimedia Commons: bestandsnaam, maker en licentie (naamsvermelding is verplicht). */
export interface CatalogImage {
  f: string;
  a: string;
  l: string;
}

const IMAGES = images as Record<string, CatalogImage>;

let byName: Map<string, string> | undefined;

/** Foto bij een catalogus-id; zonder koppeling zoeken we op exact dezelfde naam. */
export function catalogImage(catalogId?: string, name?: string): CatalogImage | undefined {
  if (catalogId && IMAGES[catalogId]) return IMAGES[catalogId];
  // Stond de kaas dubbel, dan mag de foto van het samengevoegde item.
  const merged = catalogId && mergedInto(catalogId).find((id) => IMAGES[id]);
  if (merged) return IMAGES[merged];
  if (!name || (catalogId && !catalogId.startsWith('u:'))) return undefined;
  byName ??= new Map(
    [...curated, ...wikidata, ...wikidataMore].filter((e) => IMAGES[e.id]).reverse().map((e) => [normalize(e.name), e.id] as const),
  );
  const id = byName.get(normalize(name));
  return id ? IMAGES[id] : undefined;
}

/** Commons schaalt de foto zelf; vaste breedtes houden de offline cache klein. */
export function imageUrl(img: CatalogImage, width: 320 | 640 = 320): string {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(img.f)}?width=${width}`;
}

export function imagePage(img: CatalogImage): string {
  return `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(img.f)}`;
}
