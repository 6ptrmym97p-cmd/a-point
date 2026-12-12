import { describe, expect, it } from 'vitest';
import type { CatalogEntry, Maker } from '../../db/types';
import { cleanData, diffData, mergeCommunity, type Contribution } from './merge';

const catalog: CatalogEntry[] = [
  { id: 'texelse-schapenkaas', name: 'Texelse schapenkaas', country: 'Nederland', region: 'Texel', milkAnimal: 'schaap' },
  { id: 'wd-q1', name: 'Comté', country: 'Frankrijk', style: 'hard', pdo: true },
];
const makers: Maker[] = [{ id: 'captein', name: 'Kaasboerderij Captein', kind: 'boerderij', place: 'Zoeterwoude', region: 'Zuid-Holland', country: 'Nederland' }];

let n = 0;
function row(over: Partial<Contribution>): Contribution {
  n++;
  const t = `2026-12-0${Math.min(n, 9)}T10:00:00Z`;
  return { id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, kind: 'cheese', data: {}, status: 'approved', createdAt: t, updatedAt: t, reviewedAt: t, ...over };
}

describe('mergeCommunity', () => {
  it('nieuwe maker en een kaas van die maker komen erbij', () => {
    const maker = row({ kind: 'maker', data: { name: 'Kaasboerderij De Wilgen', kind: 'boerderij', place: 'Haastrecht', country: 'Nederland' } });
    const cheese = row({ data: { name: 'Wilgenkaas', milkAnimal: 'koe', style: 'halfhard', makerId: `c:${maker.id}`, raw: true } });
    const out = mergeCommunity([maker, cheese], catalog, makers);
    expect(out.makers.at(-1)).toMatchObject({ id: `c:${maker.id}`, name: 'Kaasboerderij De Wilgen', src: 'gemeenschap' });
    expect(out.catalog.at(-1)).toEqual({
      id: `c:${cheese.id}`,
      name: 'Wilgenkaas',
      community: 'nieuw',
      milkAnimal: 'koe',
      style: 'halfhard',
      makerId: `c:${maker.id}`,
      raw: true,
    });
    expect(out.catalog).toHaveLength(3);
  });

  it('een aanvulling past alleen de genoemde velden aan; null of false wist een veld', () => {
    const out = mergeCommunity([row({ target: 'wd-q1', data: { region: 'Jura', pdo: false } })], catalog, makers);
    expect(out.catalog[1]).toEqual({ id: 'wd-q1', name: 'Comté', country: 'Frankrijk', style: 'hard', region: 'Jura', community: 'aangevuld' });
    const out2 = mergeCommunity([row({ kind: 'maker', target: 'captein', data: { region: null, web: 'https://captein.nl' } })], catalog, makers);
    expect(out2.makers[0]).toEqual({ id: 'captein', name: 'Kaasboerderij Captein', kind: 'boerderij', place: 'Zoeterwoude', country: 'Nederland', web: 'https://captein.nl', aangevuld: true });
  });

  it('aanvullingen op hetzelfde veld: de laatst goedgekeurde wint, ook als die eerder werd ingestuurd', () => {
    const early = row({ target: 'texelse-schapenkaas', data: { region: 'Waddeneilanden' }, reviewedAt: '2026-12-20T00:00:00Z' });
    const late = row({ target: 'texelse-schapenkaas', data: { region: 'Noord-Holland' }, reviewedAt: '2026-12-10T00:00:00Z' });
    expect(mergeCommunity([early, late], catalog, makers).catalog[0].region).toBe('Waddeneilanden');
  });

  it('een aanvulling op een nieuwe kaas uit de gedeelde catalogus werkt ook', () => {
    const cheese = row({ data: { name: 'Nieuwkaas' } });
    const fix = row({ target: `c:${cheese.id}`, data: { name: 'Nieuwe kaas', country: 'België' } });
    expect(mergeCommunity([cheese, fix], catalog, makers).catalog.at(-1)).toMatchObject({ name: 'Nieuwe kaas', country: 'België', community: 'nieuw' });
  });

  it('wachtende en afgewezen voorstellen tellen niet mee, en rommel ook niet', () => {
    const out = mergeCommunity(
      [
        row({ status: 'pending', data: { name: 'Wacht' } }),
        row({ status: 'rejected', data: { name: 'Nee' } }),
        row({ data: { country: 'Zonder naam' } }),
      ],
      catalog,
      makers,
    );
    expect(out.catalog).toHaveLength(2);
  });
});

describe('cleanData', () => {
  it('houdt alleen bekende velden met geldige waarden over', () => {
    expect(
      cleanData('maker', { name: '  De   Wilgen ', kind: 'kasteel', web: 'javascript:alert(1)', prijs: 3, place: '' }, false),
    ).toEqual({ name: 'De Wilgen' });
    expect(cleanData('cheese', { name: 'Kaas', raw: 'ja', pdo: true, milkAnimal: 'koe' }, false)).toEqual({ name: 'Kaas', pdo: true, milkAnimal: 'koe' });
  });

  it('soort en korst, en oude soorten worden zachte kaas met die korst', () => {
    expect(cleanData('cheese', { name: 'Taleggio', style: 'zacht', rind: 'gewassen' }, false)).toEqual({ name: 'Taleggio', style: 'zacht', rind: 'gewassen' });
    expect(cleanData('cheese', { name: 'Chaource', style: 'witte-korst' }, false)).toEqual({ name: 'Chaource', style: 'zacht', rind: 'witte-schimmel' });
    expect(cleanData('cheese', { name: 'Kaas', style: 'gewassen-korst', rind: 'natuurlijk' }, false)).toEqual({ name: 'Kaas', style: 'zacht', rind: 'natuurlijk' });
    expect(cleanData('cheese', { name: 'Kaas', style: 'smeuig', rind: 'plastic' }, false)).toEqual({ name: 'Kaas' });
  });

  it('null alleen bij een aanvulling, en nooit voor de naam', () => {
    expect(cleanData('cheese', { name: null, region: null }, true)).toEqual({ region: null });
    expect(cleanData('cheese', { name: 'Kaas', region: null }, false)).toEqual({ name: 'Kaas' });
  });
});

describe('diffData', () => {
  it('alleen wat veranderde, null voor wat je leegmaakte', () => {
    const before = { name: 'Comté', country: 'Frankrijk', region: 'Jura', pdo: true };
    expect(diffData(before, { name: 'Comté', country: 'Frankrijk', region: null, pdo: true, raw: false, style: 'hard' })).toEqual({
      region: null,
      style: 'hard',
    });
    expect(diffData(before, { name: 'Comté', pdo: false })).toEqual({ pdo: false });
  });
});
