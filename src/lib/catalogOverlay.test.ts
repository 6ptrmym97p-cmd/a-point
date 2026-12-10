import { describe, expect, it } from 'vitest';
import overlay from '../data/catalog-gi.json';
import { BUILT_IN } from './catalog';
import { canonicalId, mergedInto } from './catalogOverlay';

const byId = new Map(BUILT_IN.map((e) => [e.id, e]));

describe('catalogus met het EU-register', () => {
  it('heeft geen dubbele ids', () => {
    expect(byId.size).toBe(BUILT_IN.length);
  });

  it('samengevoegde kazen zijn weg, en hun oude id wijst naar de kaas die bleef', () => {
    for (const [old, kept] of Object.entries(overlay.samen)) {
      expect(byId.has(old), old).toBe(false);
      expect(byId.has(kept), kept).toBe(true);
      expect(canonicalId(old)).toBe(kept);
      expect(mergedInto(kept)).toContain(old);
    }
    expect(canonicalId('comte')).toBe('comte');
  });

  it('wat geen kaas is, staat er niet in', () => {
    for (const id of overlay.weg) expect(byId.has(id)).toBe(false);
  });

  it('voegt de beschermde kazen toe die ontbraken', () => {
    const kaffeost = BUILT_IN.find((e) => e.name === 'Kaffeost');
    expect(kaffeost).toMatchObject({ country: 'Zweden', pdo: true, gi: 'PDO-SE-03014' });
    expect(BUILT_IN.find((e) => e.name === 'Edam Holland')).toMatchObject({ country: 'Nederland', pgi: true, pdo: false });
  });

  it('markeert bekende kazen als BOB of BGA', () => {
    expect(byId.get('manchego')).toMatchObject({ pdo: true, gi: 'PDO-ES-0087' });
    // Een BGA is geen BOB, ook niet als een bron dat zei.
    for (const e of BUILT_IN) if (e.pgi) expect(e.pdo, e.id).toBe(false);
  });

  it('zet elke kaas onder een echt land, met de streek erbij', () => {
    const countries = new Set(BUILT_IN.map((e) => e.country));
    for (const c of ['Engeland', 'Schotland', 'Wales', 'Québec', 'Asturië', 'Corsica', 'Volksrepubliek China']) {
      expect(countries.has(c), c).toBe(false);
    }
    expect(byId.get('blue-stilton')).toMatchObject({ country: 'Verenigd Koninkrijk', region: 'East Midlands' });
    expect(byId.get('wd-q1266163')).toMatchObject({ country: 'Verenigd Koninkrijk', region: 'Schotland' }); // Dunlop
    expect(byId.get('wd-q255819')).toMatchObject({ country: 'Italië', region: 'Sardinië' }); // casu marzu
  });

  it('heeft nette namen', () => {
    const messy = BUILT_IN.filter((e) => !e.community && /[/;]|D\.O\.P|\b(PGI|PDO|DOP|IGP)\b|voorgedragen/.test(e.name));
    expect(messy.map((e) => e.name)).toEqual([]);
  });
});
