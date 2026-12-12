import { describe, expect, it } from 'vitest';
import more from '../data/catalog-wikidata-meer.json';
import { BUILT_IN } from './catalog';
import { canonicalId } from './catalogOverlay';
import { normalize } from './format';

const byId = new Map(BUILT_IN.map((e) => [e.id, e]));

describe('extra kazen uit Wikidata', () => {
  it('staan in de catalogus, elk met een Wikidata-id, een naam en een land', () => {
    expect(more.length).toBeGreaterThan(250);
    for (const e of more) {
      expect(e.id, e.name).toMatch(/^wd-q\d+$/);
      expect(e.name.trim(), e.id).not.toBe('');
      // Een dubbele is opgegaan in een ander item; dat telt.
      expect(byId.get(canonicalId(e.id))?.country, e.id).toBeTruthy();
    }
  });

  it('staan er niet dubbel in, ook niet onder dezelfde naam bij een andere bron', () => {
    const ids = new Set(more.map((e) => e.id));
    const names = new Map<string, string>();
    for (const e of BUILT_IN) if (!ids.has(e.id)) names.set(normalize(e.name), e.id);
    const doubles = more.filter((e) => names.has(normalize(e.name))).map((e) => `${e.name} = ${names.get(normalize(e.name))}`);
    expect(doubles).toEqual([]);
  });

  it('vult landen aan die nog ontbraken en plaatst kazen goed', () => {
    expect(byId.get('wd-q2569808')).toMatchObject({ name: 'Wigmore', country: 'Verenigd Koninkrijk', milkAnimal: 'schaap' });
    expect(byId.get('wd-q109729155')).toMatchObject({ name: 'Mycella', country: 'Denemarken' });
    expect(byId.get('wd-q7780958')).toMatchObject({ name: 'Dali ni Horbo', country: 'Indonesië' });
    expect(byId.get('wd-q2085762')).toMatchObject({ name: 'Philadelphia', country: 'Verenigde Staten' });
  });

  it('laat merken van smeltkaas, gerechten en algemene soorten weg', () => {
    const names = new Set(more.map((e) => e.name));
    for (const n of ['Kiri', 'Kraft Singles', 'Cheez Whiz', 'Mattar paneer', 'Geraspte kaas', 'Halbhartkäse', 'Swiss']) {
      expect(names.has(n), n).toBe(false);
    }
  });
});
