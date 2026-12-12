import { describe, expect, it } from 'vitest';
import { decodeStinkertje, encodeStinkertje } from './stinkertje';

describe('stinkertje', () => {
  it('overleeft een rondje coderen, ook met accenten', () => {
    const s = { name: 'Époisses', maker: 'Berthaut', country: 'Frankrijk', style: 'zacht' as const, rind: 'gewassen' as const, rating: 4.5, note: 'Stinkt héérlijk', from: 'Sem' };
    expect(decodeStinkertje(encodeStinkertje(s))).toEqual({ ...s, milkAnimal: undefined, region: undefined, pdo: undefined });
  });

  it('leest oude links met witte of gewassen korst als soort', () => {
    const old = btoa(JSON.stringify({ v: 1, n: 'Époisses', s: 'gewassen-korst' }));
    expect(decodeStinkertje(old)).toMatchObject({ style: 'zacht', rind: 'gewassen' });
  });

  it('negeert onbekende waarden en rare scores', () => {
    const raw = btoa(JSON.stringify({ v: 1, n: 'Kaas', a: 'paard', s: 'plastic', sc: 99, p: 'ja' }));
    const s = decodeStinkertje(raw)!;
    expect(s.name).toBe('Kaas');
    expect(s.milkAnimal).toBeUndefined();
    expect(s.style).toBeUndefined();
    expect(s.rating).toBeUndefined();
    expect(s.pdo).toBeUndefined();
  });

  it('weigert kapotte links en links zonder naam', () => {
    expect(decodeStinkertje('%%%')).toBeUndefined();
    expect(decodeStinkertje(btoa(JSON.stringify({ v: 1 })))).toBeUndefined();
    expect(decodeStinkertje(btoa(JSON.stringify({ v: 2, n: 'x' })))).toBeUndefined();
  });
});
