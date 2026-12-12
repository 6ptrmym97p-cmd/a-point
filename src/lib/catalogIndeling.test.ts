import { describe, expect, it } from 'vitest';
import data from '../data/catalog-indeling.json';
import { BUILT_IN } from './catalog';
import { MILK_ANIMALS, RINDS, STYLES } from './labels';

const byId = new Map(BUILT_IN.map((e) => [e.id, e]));
const STYLE = new Set(STYLES.map((s) => s.value as string));
const RIND = new Set(RINDS.map((r) => r.value as string));
const MILK = new Set(MILK_ANIMALS.map((m) => m.value as string));

describe('indeling van de catalogus', () => {
  it('alleen bekende soorten, korsten en melkdieren, en elk id bestaat', () => {
    const kazen = data.kazen as Record<string, { s?: string; k?: string; m?: string; r?: number }>;
    expect(Object.keys(kazen).length).toBeGreaterThan(1000);
    for (const [id, k] of Object.entries(kazen)) {
      expect(byId.has(id), id).toBe(true);
      if (k.s) expect(STYLE.has(k.s), `${id} ${k.s}`).toBe(true);
      if (k.k) expect(RIND.has(k.k), `${id} ${k.k}`).toBe(true);
      if (k.m) expect(MILK.has(k.m), `${id} ${k.m}`).toBe(true);
    }
  });

  it('geen oude soorten meer in de ingebouwde catalogus', () => {
    expect(BUILT_IN.filter((e) => e.style && !STYLE.has(e.style)).map((e) => `${e.id} ${e.style}`)).toEqual([]);
    expect(BUILT_IN.filter((e) => e.rind && !RIND.has(e.rind)).map((e) => `${e.id} ${e.rind}`)).toEqual([]);
  });

  it('bekende kazen staan goed', () => {
    const find = (name: string) => BUILT_IN.find((e) => e.name === name);
    expect(find('Brie de Meaux')).toMatchObject({ style: 'zacht', rind: 'witte-schimmel', milkAnimal: 'koe', raw: true });
    expect(find('Époisses')).toMatchObject({ style: 'zacht', rind: 'gewassen' });
    expect(find('Roquefort')).toMatchObject({ style: 'blauw', milkAnimal: 'schaap' });
    expect(find('Comté')).toMatchObject({ style: 'hard', rind: 'natuurlijk', milkAnimal: 'koe' });
    expect(find('Feta')).toMatchObject({ style: 'pekel', rind: 'geen' });
    expect(find('Gouda Holland')).toMatchObject({ style: 'halfhard', rind: 'coating', milkAnimal: 'koe' });
  });

  it('verse, pekel-, wei- en smeltkaas hebben geen korst', () => {
    const wrong = BUILT_IN.filter((e) => e.style && ['vers', 'pekel', 'wei', 'smelt'].includes(e.style) && e.rind && e.rind !== 'geen');
    expect(wrong.map((e) => `${e.id} ${e.name}`)).toEqual([]);
  });
});
