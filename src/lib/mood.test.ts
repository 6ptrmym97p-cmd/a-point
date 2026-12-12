import { describe, expect, it } from 'vitest';
import { filterItems, type MoodItem, nextStep, optionsFor, STEPS } from './mood';

const item = (key: string, rest: Partial<MoodItem>): MoodItem => ({ key, name: key, href: '#', ...rest });

const ITEMS: MoodItem[] = [
  item('comte', { style: 'hard', milkAnimal: 'koe', country: 'Frankrijk', pdo: true }),
  item('manchego', { style: 'hard', milkAnimal: 'schaap', country: 'Spanje', pdo: true, onBoard: true, tags: ['nootachtig'] }),
  item('epoisses', { style: 'zacht', rind: 'gewassen', milkAnimal: 'koe', country: 'Frankrijk', pdo: true }),
  item('valencay', { style: 'zacht', rind: 'natuurlijk', milkAnimal: 'geit', country: 'Frankrijk', pdo: true }),
  item('roquefort', { style: 'blauw', milkAnimal: 'schaap', country: 'Frankrijk' }),
  item('onbekend', { country: 'Nederland' }),
];

describe('waar heb ik zin in', () => {
  it('begint met hard of zacht, met aantallen', () => {
    const next = nextStep(ITEMS, {})!;
    expect(next.step.id).toBe('stevig');
    expect(next.options).toEqual([
      { value: 'hard', label: 'Hard', count: 2 },
      { value: 'zacht', label: 'Zacht', count: 2 },
      { value: 'blauw', label: 'Blauw', count: 1 },
    ]);
  });

  it('vraagt naar de korst alleen bij zacht', () => {
    const korst = nextStep(ITEMS, { stevig: 'zacht' })!;
    expect(korst.step.id).toBe('korst');
    expect(korst.options.map((o) => o.value)).toEqual(['gewassen', 'natuurlijk']);
    expect(nextStep(ITEMS, { stevig: 'hard' })!.step.id).toBe('dier');
  });

  it('zet soorten zonder vaste stevigheid onder iets anders', () => {
    const more = [...ITEMS, item('mozzarella', { style: 'pasta-filata', milkAnimal: 'buffel' }), item('feta', { style: 'pekel', milkAnimal: 'schaap' })];
    expect(nextStep(more, {})!.options.at(-1)).toEqual({ value: 'anders', label: 'Iets anders', count: 2 });
    expect(nextStep(more, { stevig: 'anders' })!.step.id).toBe('soort');
    expect(filterItems(more, { stevig: 'anders', soort: 'pekel' }).map((i) => i.key)).toEqual(['feta']);
  });

  it('laat kazen afvallen die niet passen of waarvan het onbekend is', () => {
    expect(filterItems(ITEMS, { stevig: 'hard' }).map((i) => i.key)).toEqual(['comte', 'manchego']);
    expect(filterItems(ITEMS, { stevig: null }).length).toBe(ITEMS.length);
  });

  it('slaat vragen over die niets meer onderscheiden', () => {
    // Na hard + koe is alleen Comté over: geen vraag meer.
    expect(nextStep(ITEMS, { stevig: 'hard', dier: 'koe' })).toBeUndefined();
    // Bij zacht zijn beide kazen Frans en AOP, dus na de korst valt er niets te kiezen.
    expect(nextStep(ITEMS, { stevig: 'zacht', korst: null, dier: null })).toBeUndefined();
  });

  it('haalt smaak uit je eigen proefnotities', () => {
    const smaak = STEPS.find((s) => s.id === 'smaak')!;
    expect(optionsFor(smaak, ITEMS)).toEqual([{ value: 'Nootachtig', label: 'Nootachtig', count: 1 }]);
  });
});
