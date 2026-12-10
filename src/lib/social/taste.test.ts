import { describe, expect, it } from 'vitest';
import { tasteSummary } from './taste';

const r = (userId: string, tags: string[], pairing: string[] = [], drink?: string) => ({ userId, tags, pairing, drink });

describe('tasteSummary', () => {
  it('telt smaaknoten van verschillende proevers, het vaakst eerst', () => {
    const s = tasteSummary([r('a', ['nootachtig', 'romig']), r('b', ['Nootachtig', 'zoutig']), r('c', ['nootachtig', 'romig'])]);
    expect(s.tags).toEqual([
      { label: 'nootachtig', count: 3 },
      { label: 'romig', count: 2 },
    ]);
  });

  it('telt een proever die dezelfde kaas vaker proefde maar één keer', () => {
    const s = tasteSummary([r('a', ['pittig']), r('a', ['pittig']), r('b', ['romig'])]);
    expect(s.tags).toEqual([]);
  });

  it('bij één recensie telt alles', () => {
    const s = tasteSummary([r('a', ['hooi'], ['vijgen'], 'Riesling')]);
    expect(s).toEqual({ tags: [{ label: 'hooi', count: 1 }], pairing: [{ label: 'vijgen', count: 1 }], drink: [{ label: 'Riesling', count: 1 }] });
  });

  it('drankjes zonder onderscheid in hoofdletters', () => {
    const s = tasteSummary([r('a', [], [], 'Riesling'), r('b', [], [], 'riesling '), r('c', [], [], 'Bier')]);
    expect(s.drink).toEqual([{ label: 'Riesling', count: 2 }]);
  });
});
