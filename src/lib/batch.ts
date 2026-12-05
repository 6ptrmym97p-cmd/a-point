import { alive, db } from '../db/db';
import type { Cheese, DateStr, StatedAge } from '../db/types';
import { decodeKaasmerk } from '../decoders';
import { AGE_STOPS, daysBetween, nearestStop, toDays } from './age';
import { today } from './format';

export const normalizeBatch = (code: string) => code.replace(/[\s.\-/]/g, '').toUpperCase();

export interface BatchMatch {
  cheese?: Cheese;
  productionDate?: DateStr;
  /** Leeftijd vandaag, afgeleid uit een eerdere aankoop met opgegeven leeftijd. */
  statedAge?: StatedAge;
  source: 'eerder ingevoerd' | string;
}

/**
 * Zoekt een batchcode op in je eigen aankopen (het lokale batchcode-geheugen) en in de decoders.
 * Een gedeelde database met codes van anderen vraagt een server; die komt later.
 */
export async function lookupBatch(code: string): Promise<BatchMatch | undefined> {
  const key = normalizeBatch(code);
  if (key.length < 3) return undefined;
  const purchases = alive(await db.purchases.toArray())
    .filter((p) => p.kaasmerkCode && normalizeBatch(p.kaasmerkCode) === key)
    .sort((a, b) => (b.productionDate ? 1 : 0) - (a.productionDate ? 1 : 0) || b.date.localeCompare(a.date));
  const p = purchases[0];
  if (p) {
    const cheese = await db.cheeses.get(p.cheeseId);
    const live = cheese && !cheese.deletedAt ? cheese : undefined;
    if (p.productionDate) return { cheese: live, productionDate: p.productionDate, source: 'eerder ingevoerd' };
    if (p.statedAge) {
      const days = toDays(p.statedAge) + daysBetween(p.date, today());
      return { cheese: live, statedAge: AGE_STOPS[nearestStop({ value: days, unit: 'dagen' })], source: 'eerder ingevoerd' };
    }
    return { cheese: live, source: 'eerder ingevoerd' };
  }
  const decoded = decodeKaasmerk(code);
  return decoded ? { productionDate: decoded.date, source: decoded.decoder } : undefined;
}
