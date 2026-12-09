import { useLiveQuery } from 'dexie-react-hooks';
import { type Age, ageOn } from '../lib/age';
import { average, compareNl } from '../lib/format';
import { alive, db } from './db';
import type { Cheese, Purchase, Shop, Tasting } from './types';

export interface CheeseSummary {
  cheese: Cheese;
  purchases: Purchase[];
  tastings: Tasting[];
  avgRating?: number;
  lastTasting?: Tasting;
  lastPurchase?: Purchase;
  shopIds: string[];
  lastActivity: string;
  /** Leeftijd bij het laatste proefmoment. */
  lastAge?: Age;
}

export function tastingAge(t: Tasting, purchases: Purchase[]): Age | undefined {
  const p = purchases.find((x) => x.id === t.purchaseId);
  return p ? ageOn(p, t.date) : undefined;
}

export interface Board {
  summaries: CheeseSummary[];
  shops: Shop[];
  shopById: Map<string, Shop>;
}

export async function loadBoard(): Promise<Board> {
  const [cheeses, purchases, tastings, shops] = await Promise.all([
    db.cheeses.toArray(),
    db.purchases.toArray(),
    db.tastings.toArray(),
    db.shops.toArray(),
  ]);
  const ps = alive(purchases);
  const ts = alive(tastings);
  const summaries = alive(cheeses).map((cheese) => {
    const cp = ps.filter((p) => p.cheeseId === cheese.id).sort((a, b) => b.date.localeCompare(a.date));
    const ct = ts.filter((t) => t.cheeseId === cheese.id).sort((a, b) => b.date.localeCompare(a.date));
    const created = new Date(cheese.createdAt).toISOString().slice(0, 10);
    return {
      cheese,
      purchases: cp,
      tastings: ct,
      avgRating: average(ct.map((t) => t.rating)),
      lastTasting: ct[0],
      lastPurchase: cp[0],
      shopIds: [...new Set(cp.map((p) => p.shopId).filter((x): x is string => !!x))],
      lastActivity: [ct[0]?.date, cp[0]?.date, created].filter(Boolean).sort().at(-1)!,
      lastAge: ct[0] ? tastingAge(ct[0], cp) : undefined,
    };
  });
  const liveShops = alive(shops).sort((a, b) => compareNl(a.name, b.name));
  return { summaries, shops: liveShops, shopById: new Map(liveShops.map((s) => [s.id, s])) };
}

export function useBoard(): Board | undefined {
  return useLiveQuery(loadBoard, []);
}

export function useCheese(id?: string) {
  return useLiveQuery(async () => {
    if (!id) return null;
    const board = await loadBoard();
    return { summary: board.summaries.find((s) => s.cheese.id === id) ?? null, shopById: board.shopById, summaries: board.summaries };
  }, [id]);
}
