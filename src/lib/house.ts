import type { CheeseSummary } from '../db/queries';
import type { Cheese, Shop } from '../db/types';
import { average, normalize } from './format';

/**
 * Het "huis" van een kaas, zoals het domaine bij wijn: wie hem maakte of affineerde.
 * Comté van de ene affineur is een andere kaas dan die van de andere; daarom vergelijk je per huis.
 */
export function houseOf(c: Pick<Cheese, 'maker' | 'affineur'>): string | undefined {
  const maker = c.maker?.trim();
  const affineur = c.affineur?.trim();
  if (maker && affineur && normalize(maker) !== normalize(affineur)) return `${maker}, affinage ${affineur}`;
  return maker || affineur || undefined;
}

/** Dezelfde kaas (uit de catalogus of met dezelfde naam), ongeacht het huis. */
export function sameCheese(a: Pick<Cheese, 'name' | 'catalogId'>, b: Pick<Cheese, 'name' | 'catalogId'>): boolean {
  if (a.catalogId && b.catalogId) return a.catalogId === b.catalogId;
  return normalize(a.name) === normalize(b.name);
}

/** Dezelfde kaas van hetzelfde huis: dan is het een nieuwe aankoop, anders een nieuwe kaas op je plank. */
export function sameHouse(a: Pick<Cheese, 'maker' | 'affineur'>, b: Pick<Cheese, 'maker' | 'affineur'>): boolean {
  return normalize(houseOf(a) ?? '') === normalize(houseOf(b) ?? '');
}

export interface HouseRow {
  key: string;
  house?: string;
  shop?: string;
  cheeseId: string;
  avg?: number;
  n: number;
}

/**
 * Alle versies van een kaas op je plank, per huis en kaasboer, met de gemiddelde score.
 * Ongeproefde aankopen tellen mee (zonder score), zodat je ziet waar je hem nog moet proberen.
 */
export function compareHouses(base: Cheese, summaries: CheeseSummary[], shopById: Map<string, Shop>): HouseRow[] {
  const groups = new Map<string, { house?: string; shop?: string; cheeseId: string; ratings: number[] }>();
  const add = (house: string | undefined, shop: string | undefined, cheeseId: string, rating?: number) => {
    const key = `${normalize(house ?? '')}|${normalize(shop ?? '')}`;
    const g = groups.get(key) ?? { house, shop, cheeseId, ratings: [] };
    if (rating !== undefined) g.ratings.push(rating);
    groups.set(key, g);
  };
  for (const s of summaries) {
    if (!sameCheese(base, s.cheese)) continue;
    const house = houseOf(s.cheese);
    const shopName = (purchaseId?: string) => {
      const id = s.purchases.find((p) => p.id === purchaseId)?.shopId;
      return id ? shopById.get(id)?.name : undefined;
    };
    for (const t of s.tastings) add(house, shopName(t.purchaseId), s.cheese.id, t.rating);
    for (const p of s.purchases) if (!s.tastings.some((t) => t.purchaseId === p.id)) add(house, shopName(p.id), s.cheese.id);
    if (s.tastings.length === 0 && s.purchases.length === 0) add(house, undefined, s.cheese.id);
  }
  return [...groups.entries()]
    .map(([key, g]) => ({ key, house: g.house, shop: g.shop, cheeseId: g.cheeseId, avg: average(g.ratings), n: g.ratings.length }))
    .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1) || b.n - a.n);
}
