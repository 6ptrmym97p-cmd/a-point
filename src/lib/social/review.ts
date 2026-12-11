import type { Cheese, Purchase, Tasting } from '../../db/types';
import { ageOn } from '../age';
import { resolveCatalogId } from '../details';
import type { ReviewRow } from './api';

const KEY = /^[a-z0-9][a-z0-9:._-]{0,119}$/;
const AXES = ['intensity', 'salt', 'maturity', 'body'];

/**
 * Waaronder een kaas recensies verzamelt: zijn id in de catalogus. Zo komen alle Comté’s van alle proevers bij
 * elkaar. Een eigen kaas die nergens in de catalogus staat, heeft (nog) geen gedeelde pagina.
 */
export function cheeseKeyOf(c: Pick<Cheese, 'catalogId' | 'name'>): string | undefined {
  const id = resolveCatalogId(c.catalogId, c.name);
  return id && KEY.test(id) ? id : undefined;
}

function clip(s: string | undefined, max: number): string | null {
  const t = s?.trim();
  if (!t) return null;
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

const shortList = (list: string[], max: number) => [...new Set(list.map((s) => s.trim()).filter((s) => s && s.length <= 40))].slice(0, max);

/**
 * Een proefmoment als recensie. Alleen wat openbaar mag: sterren, datum, smaak, notities, wat je erbij dronk en
 * de leeftijd van de kaas. Met wie je at, waar en voor hoeveel je kocht gaan nooit mee.
 */
export function toReviewRow(t: Tasting, cheese: Cheese, purchases: Purchase[]): ReviewRow | undefined {
  const key = cheeseKeyOf(cheese);
  if (!key || !t.rating) return undefined;
  const p = purchases.find((x) => x.id === t.purchaseId);
  const age = p ? ageOn(p, t.date) : undefined;
  const ageOk = age && age.days >= 0 && age.days <= 20000;
  const profile = Object.fromEntries(Object.entries(t.profile ?? {}).filter(([k, v]) => AXES.includes(k) && typeof v === 'number' && v >= 1 && v <= 5));
  return {
    id: t.id,
    cheese_key: key,
    cheese_name: clip(cheese.name, 120) ?? key,
    rating: Math.min(5, Math.max(0.5, Math.round(t.rating * 2) / 2)),
    tasted_on: t.date,
    notes: clip(t.notes, 2000),
    tags: shortList(t.tags, 30),
    texture: clip(t.texture, 40),
    drink: clip(t.drink, 120),
    pairing: shortList(t.pairing, 20),
    profile: Object.keys(profile).length ? profile : null,
    age_days: ageOk ? age.days : null,
    age_exact: ageOk ? age.exact : null,
  };
}
