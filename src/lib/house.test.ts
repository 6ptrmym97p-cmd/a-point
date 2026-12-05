import { describe, expect, it } from 'vitest';
import type { CheeseSummary } from '../db/queries';
import type { Cheese, Purchase, Shop, Tasting } from '../db/types';
import { compareHouses, houseOf, sameCheese, sameHouse } from './house';

const meta = { createdAt: 0, updatedAt: 0 };
const cheese = (id: string, rest: Partial<Cheese>): Cheese => ({ id, name: 'Comté', catalogId: 'comte', ...meta, ...rest });
const purchase = (id: string, cheeseId: string, shopId?: string): Purchase => ({ id, cheeseId, date: '2026-11-01', shopId, ...meta });
const tasting = (id: string, cheeseId: string, purchaseId: string, rating: number): Tasting =>
  ({ id, cheeseId, purchaseId, rating, date: '2026-11-02', tags: [], ...meta }) as unknown as Tasting;
const summary = (c: Cheese, purchases: Purchase[], tastings: Tasting[]) => ({ cheese: c, purchases, tastings }) as CheeseSummary;

const shops = new Map<string, Shop>([
  ['s1', { id: 's1', name: 'Kaashuis Noord', ...meta }],
  ['s2', { id: 's2', name: 'Markt', ...meta }],
]);

describe('huis van een kaas', () => {
  it('maker en affineur samen, of een van beide', () => {
    expect(houseOf({ maker: 'Fruitière de Doubs', affineur: 'Marcel Petite' })).toBe('Fruitière de Doubs, affinage Marcel Petite');
    expect(houseOf({ affineur: 'Marcel Petite' })).toBe('Marcel Petite');
    expect(houseOf({ maker: ' ' })).toBeUndefined();
  });

  it('herkent dezelfde kaas en hetzelfde huis', () => {
    expect(sameCheese({ name: 'Comté', catalogId: 'comte' }, { name: 'Comte 24 mnd', catalogId: 'comte' })).toBe(true);
    expect(sameCheese({ name: 'Comté' }, { name: 'comte' })).toBe(true);
    expect(sameHouse({ maker: 'Marcel Petite' }, { maker: 'marcel petite ' })).toBe(true);
    expect(sameHouse({ maker: 'Marcel Petite' }, { maker: 'Essex' })).toBe(false);
  });

  it('vergelijkt per huis en kaasboer, beste eerst, ongeproefd onderaan', () => {
    const a = cheese('a', { affineur: 'Marcel Petite' });
    const b = cheese('b', { affineur: 'Essex' });
    const c = cheese('c', { maker: 'Iemand anders' });
    const other = cheese('x', { name: 'Beaufort', catalogId: 'beaufort' });
    const rows = compareHouses(
      a,
      [
        summary(a, [purchase('p1', 'a', 's1'), purchase('p2', 'a', 's2')], [tasting('t1', 'a', 'p1', 4.5), tasting('t2', 'a', 'p1', 5), tasting('t3', 'a', 'p2', 3.5)]),
        summary(b, [purchase('p3', 'b', 's1')], [tasting('t4', 'b', 'p3', 4)]),
        summary(c, [purchase('p4', 'c')], []),
        summary(other, [], [tasting('t5', 'x', 'p9', 5)]),
      ],
      shops,
    );
    expect(rows.map((r) => [r.house, r.shop, r.avg, r.n])).toEqual([
      ['Marcel Petite', 'Kaashuis Noord', 4.75, 2],
      ['Essex', 'Kaashuis Noord', 4, 1],
      ['Marcel Petite', 'Markt', 3.5, 1],
      ['Iemand anders', undefined, undefined, 0],
    ]);
  });
});
