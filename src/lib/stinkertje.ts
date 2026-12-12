import type { Cheese, MilkAnimal, Rind, Style } from '../db/types';
import { normalizeKind } from './kind';
import { MILK_ANIMALS, RINDS, STYLES } from './labels';

/** Een stinkertje: een kaastip die volledig in de link zit, zonder server. */
export interface Stinkertje {
  name: string;
  maker?: string;
  region?: string;
  country?: string;
  milkAnimal?: MilkAnimal;
  style?: Style;
  rind?: Rind;
  pdo?: boolean;
  rating?: number;
  note?: string;
  from?: string;
}

const MAX = 300;

function toBase64Url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): string {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeStinkertje(s: Stinkertje): string {
  const short = { v: 1, n: s.name, m: s.maker, r: s.region, c: s.country, a: s.milkAnimal, s: s.style, k: s.rind, p: s.pdo || undefined, sc: s.rating, t: s.note, f: s.from };
  return toBase64Url(JSON.stringify(short));
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, MAX) : undefined);

/** De link komt van buiten: alleen bekende velden en waarden worden overgenomen. */
export function decodeStinkertje(data: string): Stinkertje | undefined {
  try {
    // Links van vóór versie 0.15 kunnen nog een oude soort hebben (witte of gewassen korst).
    const parsed = JSON.parse(fromBase64Url(data));
    const o = parsed && typeof parsed === 'object' ? normalizeKind({ ...parsed, style: parsed.s, rind: parsed.k }) : parsed;
    const name = str(o?.n);
    if (o?.v !== 1 || !name) return undefined;
    const rating = typeof o.sc === 'number' && o.sc >= 0.5 && o.sc <= 5 ? Math.round(o.sc * 2) / 2 : undefined;
    return {
      name,
      maker: str(o.m),
      region: str(o.r),
      country: str(o.c),
      milkAnimal: MILK_ANIMALS.some((x) => x.value === o.a) ? o.a : undefined,
      style: STYLES.some((x) => x.value === o.style) ? o.style : undefined,
      rind: RINDS.some((x) => x.value === o.rind) ? o.rind : undefined,
      pdo: o.p === true || undefined,
      rating,
      note: str(o.t),
      from: str(o.f),
    };
  } catch {
    return undefined;
  }
}

export function stinkertjeFrom(c: Cheese, rating: number | undefined, note: string, from: string): Stinkertje {
  return {
    name: c.name,
    maker: c.maker,
    region: c.region,
    country: c.country,
    milkAnimal: c.milkAnimal,
    style: c.style,
    rind: c.rind,
    pdo: c.pdo,
    rating: rating ? Math.round(rating * 2) / 2 : undefined,
    note: note.trim() || undefined,
    from: from.trim() || undefined,
  };
}

export function stinkertjeUrl(s: Stinkertje): string {
  return `${location.origin}${location.pathname}#/stinkertje?d=${encodeStinkertje(s)}`;
}
