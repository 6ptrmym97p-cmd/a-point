import data from '../data/catalog-indeling.json';
import type { CatalogEntry, MilkAnimal, Rind, Style } from '../db/types';

/**
 * Soort, korst, melkdier en rauwe melk per kaas, gebouwd door scripts/build-indeling.py uit Wikidata (CC0), de omschrijvingen
 * en de naam, en voor de hele catalogus met de hand nagelopen (scripts/data/indeling-hand.json). Een kaas in deze lijst krijgt
 * precies deze waarden: wat ontbreekt is onbekend, ook als een bron eerder iets anders zei.
 */
interface Kind {
  s?: Style;
  k?: Rind;
  m?: MilkAnimal;
  r?: 1;
}
const KINDS = data.kazen as Record<string, Kind>;

export function applyIndeling(entries: CatalogEntry[]): CatalogEntry[] {
  return entries.map((e) => {
    const k = KINDS[e.id];
    if (!k) return e;
    const { style: _s, rind: _r, milkAnimal: _m, raw: _w, ...rest } = e;
    return {
      ...rest,
      ...(k.s && { style: k.s }),
      ...(k.k && { rind: k.k }),
      ...(k.m && { milkAnimal: k.m }),
      ...(k.r && { raw: true }),
    };
  });
}
