import { describe, expect, it } from 'vitest';
import type { CatalogEntry } from '../db/types';
import { similarCheeses, similarity } from './similar';

const c = (id: string, rest: Partial<CatalogEntry>): CatalogEntry => ({ id, name: id, ...rest });

const CATALOG = [
  c('epoisses', { style: 'zacht', rind: 'gewassen', milkAnimal: 'koe', country: 'Frankrijk', region: 'Bourgondië', pdo: true }),
  c('soumaintrain', { style: 'zacht', rind: 'gewassen', milkAnimal: 'koe', country: 'Frankrijk', region: 'Bourgondië' }),
  c('langres', { style: 'zacht', rind: 'gewassen', milkAnimal: 'koe', country: 'Frankrijk', region: 'Champagne', pdo: true }),
  c('chaource', { style: 'zacht', rind: 'witte-schimmel', milkAnimal: 'koe', country: 'Frankrijk', region: 'Champagne', pdo: true }),
  c('manchego', { style: 'hard', milkAnimal: 'schaap', country: 'Spanje', pdo: true }),
  c('wd-q1', { country: 'Frankrijk' }),
];

describe('vergelijkbare kazen', () => {
  it('weegt soort, korst, dier en streek', () => {
    expect(similarity(CATALOG[0], CATALOG[1])).toBe(8);
    expect(similarity(CATALOG[0], CATALOG[4])).toBe(0.5);
  });

  it('geeft de beste eerst, zonder de kaas zelf en zonder losse gelijkenissen', () => {
    expect(similarCheeses(CATALOG[0], CATALOG).map((e) => e.id)).toEqual(['soumaintrain', 'langres', 'chaource']);
  });

  it('werkt ook voor een eigen kaas zonder catalogus-id, op naam', () => {
    const own = { name: 'Époisses', style: 'zacht' as const, rind: 'gewassen' as const, milkAnimal: 'koe' as const };
    expect(similarCheeses(own, CATALOG).map((e) => e.id)).toContain('soumaintrain');
  });
});
