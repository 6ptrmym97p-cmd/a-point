import { describe, expect, it } from 'vitest';
import { grapje } from '../lib/grapje';
import { GRAPJES, type Grapje } from './grapjes';

const plekken = Object.entries(GRAPJES) as [string, Grapje[]][];

describe('grapjes', () => {
  it('elke plek heeft minstens één Nederlands grapje', () => {
    for (const [plek, lijst] of plekken) expect(lijst.filter((g) => g.nl?.trim()).length, plek).toBeGreaterThan(0);
  });

  it('kort, zonder links of HTML, en niet dubbel', () => {
    for (const [plek, lijst] of plekken) {
      const gezien = new Set<string>();
      for (const g of lijst) {
        for (const tekst of [g.nl, g.en]) {
          if (tekst === undefined) continue;
          const waar = `${plek}: ${tekst}`;
          expect(tekst.trim(), waar).not.toBe('');
          expect(tekst.length, `${waar} (te lang, hooguit 120 tekens)`).toBeLessThanOrEqual(120);
          expect(/<|>|https?:|www\./i.test(tekst), `${waar} (geen links of HTML)`).toBe(false);
        }
        expect(gezien.has(g.nl), `${plek}: dubbel: ${g.nl}`).toBe(false);
        gezien.add(g.nl);
      }
    }
  });

  it('kiest er één uit, in de taal van de app', () => {
    expect(grapje('opgeslagen', () => 0)).toBe(GRAPJES.opgeslagen[0].nl);
    expect(grapje('opgeslagen', () => 0.999)).toBe(GRAPJES.opgeslagen.at(-1)!.nl);
  });
});
