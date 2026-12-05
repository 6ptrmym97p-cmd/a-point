import { describe, expect, it } from 'vitest';
import { filterItems, type MoodItem, nextStep, optionsFor, STEPS } from './mood';

const item = (key: string, rest: Partial<MoodItem>): MoodItem => ({ key, name: key, href: '#', ...rest });

const ITEMS: MoodItem[] = [
  item('comte', { style: 'hard', milkAnimal: 'koe', country: 'Frankrijk', pdo: true }),
  item('manchego', { style: 'hard', milkAnimal: 'schaap', country: 'Spanje', pdo: true, onBoard: true, tags: ['nootachtig'] }),
  item('epoisses', { style: 'gewassen-korst', milkAnimal: 'koe', country: 'Frankrijk', pdo: true }),
  item('valencay', { style: 'witte-korst', milkAnimal: 'geit', country: 'Frankrijk', pdo: true }),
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
    expect(nextStep(ITEMS, { stevig: 'zacht' })!.step.id).toBe('korst');
    expect(nextStep(ITEMS, { stevig: 'hard' })!.step.id).toBe('dier');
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
