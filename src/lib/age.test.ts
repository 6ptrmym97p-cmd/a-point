import { describe, expect, it } from 'vitest';
import { ageGroup, ageOn, daysBetween, formatAge, formatStatedAge, ripenessClass, toDays } from './age';

describe('daysBetween', () => {
  it('telt dagen, ook over maand- en jaargrenzen', () => {
    expect(daysBetween('2026-01-31', '2026-02-01')).toBe(1);
    expect(daysBetween('2025-12-25', '2026-01-08')).toBe(14);
    expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2); // schrikkeljaar
  });
  it('heeft geen last van zomertijd', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
  });
  it('is negatief als de einddatum eerder ligt', () => {
    expect(daysBetween('2026-05-10', '2026-05-01')).toBe(-9);
  });
});

describe('ageOn', () => {
  it('rekent exact met een productiedatum', () => {
    const age = ageOn({ date: '2026-03-01', productionDate: '2025-01-01' }, '2026-03-15');
    expect(age).toEqual({ days: 438, exact: true });
  });

  it('productiedatum gaat voor de opgegeven leeftijd', () => {
    const age = ageOn({ date: '2026-03-01', productionDate: '2026-01-01', statedAge: { value: 24, unit: 'maanden' } }, '2026-03-01');
    expect(age).toEqual({ days: 59, exact: true });
  });

  it('leidt de leeftijd af: opgegeven leeftijd + dagen tot het eten', () => {
    const age = ageOn({ date: '2026-03-01', statedAge: { value: 6, unit: 'weken' } }, '2026-03-11');
    expect(age).toEqual({ days: 52, exact: false });
  });

  it('gebruikt gemiddelde maanden voor opgegeven leeftijden', () => {
    const age = ageOn({ date: '2026-03-01', statedAge: { value: 18, unit: 'maanden' } }, '2026-03-01');
    expect(age).toEqual({ days: 548, exact: false });
  });

  it('kent geen leeftijd zonder productiedatum of opgegeven leeftijd', () => {
    expect(ageOn({ date: '2026-03-01' }, '2026-03-05')).toBeUndefined();
    expect(ageOn({ date: '2026-03-01', statedAge: { value: 0, unit: 'maanden' } }, '2026-03-05')).toBeUndefined();
  });
});

describe('toDays', () => {
  it('rekent eenheden om', () => {
    expect(toDays({ value: 10, unit: 'dagen' })).toBe(10);
    expect(toDays({ value: 4, unit: 'weken' })).toBe(28);
    expect(toDays({ value: 12, unit: 'maanden' })).toBe(365);
    expect(toDays({ value: 2, unit: 'jaren' })).toBe(731);
    expect(toDays({ value: 1.5, unit: 'jaren' })).toBe(548);
  });
});

describe('formatAge', () => {
  it('toont jonge kaas in dagen of weken', () => {
    expect(formatAge(1)).toBe('1 dag');
    expect(formatAge(10)).toBe('10 dagen');
    expect(formatAge(42)).toBe('6 weken');
    expect(formatAge(69)).toBe('10 weken');
  });
  it('toont oudere kaas in maanden', () => {
    expect(formatAge(70)).toBe('2 maanden');
    expect(formatAge(30)).toBe('4 weken');
    expect(formatAge(548)).toBe('18 maanden');
    expect(formatAge(730)).toBe('24 maanden');
  });
  it('waarschuwt bij een negatieve leeftijd', () => {
    expect(formatAge(-3)).toBe('nog niet gemaakt?');
  });
});

describe('formatStatedAge', () => {
  it('gebruikt enkelvoud bij 1', () => {
    expect(formatStatedAge({ value: 1, unit: 'jaren' })).toBe('1 jaar');
    expect(formatStatedAge({ value: 18, unit: 'maanden' })).toBe('18 maanden');
    expect(formatStatedAge({ value: 1.5, unit: 'jaren' })).toBe('1,5 jaren');
  });
});

describe('ripenessClass', () => {
  it('volgt de grenzen uit de config', () => {
    expect(ripenessClass(27)).toBeUndefined();
    expect(ripenessClass(28)).toBe('jong');
    expect(ripenessClass(55)).toBe('jong');
    expect(ripenessClass(56)).toBe('jong belegen');
    expect(ripenessClass(112)).toBe('belegen');
    expect(ripenessClass(212)).toBe('belegen');
    expect(ripenessClass(213)).toBe('extra belegen'); // 7 maanden
    expect(ripenessClass(304)).toBe('oud'); // 10 maanden
    expect(ripenessClass(365)).toBe('overjarig'); // 12 maanden
    expect(ripenessClass(1000)).toBe('overjarig');
  });
});

describe('ageGroup', () => {
  it('deelt in groepen in', () => {
    expect(ageGroup(30)).toBe('lt2');
    expect(ageGroup(100)).toBe('2-6');
    expect(ageGroup(300)).toBe('6-12');
    expect(ageGroup(500)).toBe('12-24');
    expect(ageGroup(1000)).toBe('gt24');
  });
});

describe('AGE_STOPS', () => {
  it('loopt op van 1 week tot 5 jaar zonder dubbele stappen', async () => {
    const { AGE_STOPS } = await import('./age');
    const days = AGE_STOPS.map(toDays);
    expect(AGE_STOPS[0]).toEqual({ value: 1, unit: 'weken' });
    expect(AGE_STOPS.at(-1)).toEqual({ value: 60, unit: 'maanden' });
    days.slice(1).forEach((d, i) => expect(d).toBeGreaterThan(days[i]));
  });
  it('vindt de dichtstbijzijnde stap', async () => {
    const { AGE_STOPS, nearestStop } = await import('./age');
    expect(AGE_STOPS[nearestStop({ value: 18, unit: 'maanden' })]).toEqual({ value: 18, unit: 'maanden' });
    expect(AGE_STOPS[nearestStop({ value: 6, unit: 'weken' })]).toEqual({ value: 6, unit: 'weken' });
    expect(AGE_STOPS[nearestStop({ value: 2, unit: 'jaren' })]).toEqual({ value: 24, unit: 'maanden' });
    expect(AGE_STOPS[nearestStop({ value: 10, unit: 'jaren' })]).toEqual({ value: 60, unit: 'maanden' });
  });
});
