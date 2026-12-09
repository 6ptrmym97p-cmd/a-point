import { describe, expect, it } from 'vitest';
import type { Cheese, Purchase, Tasting } from '../../db/types';
import { cheeseKeyOf, toReviewRow } from './review';

const base = { createdAt: 1, updatedAt: 1 };
const cheese: Cheese = { ...base, id: 'k1', name: 'Comté', catalogId: 'comte' };
const purchase: Purchase = { ...base, id: 'p1', cheeseId: 'k1', date: '2026-11-01', shopId: 'winkel', pricePaid: 12.5, statedAge: { value: 18, unit: 'maanden' } };
const tasting: Tasting = {
  ...base,
  id: 't1',
  cheeseId: 'k1',
  purchaseId: 'p1',
  date: '2026-12-01',
  rating: 4.5,
  tags: ['nootachtig', ' karamel ', 'nootachtig'],
  texture: 'stevig',
  notes: '  Heerlijk bij de open haard  ',
  company: 'Anna en Sem',
  pairing: ['witte wijn'],
  drink: 'Vin jaune',
  profile: { intensity: 4, salt: 3.5 },
  shared: true,
};

describe('proefmoment als recensie', () => {
  it('neemt mee wat openbaar mag, met de leeftijd van de kaas', () => {
    expect(toReviewRow(tasting, cheese, [purchase])).toEqual({
      id: 't1',
      cheese_key: 'comte',
      cheese_name: 'Comté',
      rating: 4.5,
      tasted_on: '2026-12-01',
      notes: 'Heerlijk bij de open haard',
      tags: ['nootachtig', 'karamel'],
      texture: 'stevig',
      drink: 'Vin jaune',
      pairing: ['witte wijn'],
      profile: { intensity: 4, salt: 3.5 },
      age_days: expect.any(Number),
      age_exact: false,
    });
  });

  it('met wie je at, waar en voor hoeveel je kocht gaan nooit mee', () => {
    const json = JSON.stringify(toReviewRow(tasting, cheese, [purchase]));
    expect(json).not.toContain('Anna');
    expect(json).not.toContain('winkel');
    expect(json).not.toContain('12.5');
  });

  it('een eigen kaas buiten de catalogus heeft geen gedeelde pagina', () => {
    const own = { ...cheese, catalogId: 'u:123', name: 'Kaas van de buurman' };
    expect(cheeseKeyOf(own)).toBeUndefined();
    expect(toReviewRow(tasting, own, [])).toBeUndefined();
  });

  it('een kaas zonder koppeling maar met een bekende naam hoort bij die catalogusnaam', () => {
    expect(cheeseKeyOf({ name: 'comté' })).toBe('comte');
  });

  it('lege velden worden null; te lange notities worden ingekort', () => {
    const row = toReviewRow({ ...tasting, notes: 'x'.repeat(2100), drink: ' ', texture: undefined, profile: undefined, purchaseId: undefined }, cheese, [])!;
    expect(row.notes).toHaveLength(2000);
    expect(row.notes!.endsWith('…')).toBe(true);
    expect(row).toMatchObject({ drink: null, texture: null, profile: null, age_days: null, age_exact: null });
  });
});
