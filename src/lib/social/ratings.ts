import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from '../community';
import { canonicalId } from '../catalogOverlay';
import { SupabaseError } from '../supabase';
import type { Review } from './api';
import { onReviewsChanged, social } from './index';
import { t } from '../../i18n';

/**
 * Wat alle proevers samen vinden: de sterren per kaas (voor tegels en toplijsten) en reacties ("stinkerig") op recensies.
 * Zie supabase/migrations/20261210000000_ontdekken.sql.
 */

export interface Rating {
  count: number;
  average: number;
  /** Recensies van de laatste 30 dagen. */
  recent: number;
}
export type Ratings = ReadonlyMap<string, Rating>;

const RATINGS_KEY = 'a-point.sterren';
const FRESH = 10 * 60 * 1000;

/** Recensies onder een kaas die later met een andere is samengevoegd, tellen mee bij die andere. */
function parse(raw: Record<string, [number, number, number]>): Ratings {
  const out = new Map<string, Rating>();
  for (const [k, [c, a, r]] of Object.entries(raw)) {
    const key = canonicalId(k);
    const [count, average, recent] = [Number(c), Number(a), Number(r)];
    const had = out.get(key);
    out.set(
      key,
      had
        ? { count: had.count + count, average: (had.average * had.count + average * count) / (had.count + count), recent: had.recent + recent }
        : { count, average, recent },
    );
  }
  return out;
}

let ratings: { data: Ratings; at: number } | undefined = (() => {
  try {
    const c = JSON.parse(localStorage.getItem(RATINGS_KEY) ?? 'null') as { raw: Record<string, [number, number, number]>; at: number } | null;
    return c ? { data: parse(c.raw), at: c.at } : undefined;
  } catch {
    return undefined;
  }
})();
const ratingListeners = new Set<() => void>();
let loading: Promise<void> | undefined;

async function refreshRatings(): Promise<void> {
  if (!social || loading) return loading;
  loading = social
    .cheeseRatings()
    .then((raw) => {
      ratings = { data: parse(raw), at: Date.now() };
      try {
        localStorage.setItem(RATINGS_KEY, JSON.stringify({ raw, at: ratings.at }));
      } catch {
        // Vol of niet beschikbaar: dan alleen in het geheugen.
      }
      ratingListeners.forEach((l) => l());
    })
    // Offline of de migratie draaide nog niet: dan houden we wat we hadden.
    .catch((err) => console.warn('Sterren niet opgehaald:', err))
    .finally(() => (loading = undefined));
  return loading;
}

// Na delen of intrekken klopt het gemiddelde niet meer.
if (social) onReviewsChanged(() => void refreshRatings());

/** De sterren van alle proevers per kaas (catalogus-id); undefined zolang er nog niets is. */
export function useCheeseRatings(): Ratings | undefined {
  const data = useSyncExternalStore(
    (fn) => {
      ratingListeners.add(fn);
      return () => void ratingListeners.delete(fn);
    },
    () => ratings?.data,
  );
  useEffect(() => {
    if (!ratings || Date.now() - ratings.at > FRESH) void refreshRatings();
  }, []);
  return data;
}

/**
 * Best beoordeeld, eerlijk: een gemiddelde met weinig recensies trekken we naar het gemiddelde van alles
 * (Bayesiaans), zodat één keer vijf sterren niet boven twintig keer viereneenhalf komt.
 */
export function rankByRating(all: Ratings, min = 2): { key: string; rating: Rating; score: number }[] {
  let n = 0;
  let sum = 0;
  for (const r of all.values()) {
    n += r.count;
    sum += r.average * r.count;
  }
  const mean = n ? sum / n : 3.5;
  const weight = 3;
  return [...all.entries()]
    .filter(([, r]) => r.count >= min)
    .map(([key, rating]) => ({ key, rating, score: (weight * mean + rating.average * rating.count) / (weight + rating.count) }))
    .sort((a, b) => b.score - a.score || b.rating.count - a.rating.count);
}

// ── Stinkerig ─────────────────────────────────────────────────────────────────────────────────────────────────

const cheers = new Map<string, readonly [number, boolean]>();
const cheerListeners = new Set<() => void>();
const emitCheers = () => cheerListeners.forEach((l) => l());

// Bij een ander account klopt "jij riep stinkerig" niet meer.
let cheerUser = supabase?.member()?.userId;
supabase?.subscribe(() => {
  const now = supabase!.member()?.userId;
  if (now === cheerUser) return;
  cheerUser = now;
  cheers.clear();
  emitCheers();
});

const asked = new Set<string>();
let pending = new Set<string>();
let batch: ReturnType<typeof setTimeout> | undefined;

/** Haalt de stinkerig-tellers op voor recensies die we nog niet kennen, per 200 in één keer. */
export async function loadCheers(ids: string[]): Promise<void> {
  const want = [...new Set(ids)].filter((id) => !cheers.has(id) && !asked.has(id));
  if (!social || !want.length) return;
  want.forEach((id) => asked.add(id));
  for (let i = 0; i < want.length; i += 200) {
    const part = want.slice(i, i + 200);
    try {
      const got = await social.cheerCounts(part);
      for (const id of part) cheers.set(id, got[id] ? [Number(got[id][0]), !!got[id][1]] : [0, false]);
      emitCheers();
    } catch (err) {
      console.warn('Stinkerig-tellers niet opgehaald:', err);
    } finally {
      part.forEach((id) => asked.delete(id));
    }
  }
}

/** Een recensie op het scherm vraagt zijn stinkerig-teller; wat tegelijk op het scherm komt, gaat samen. */
function want(id: string) {
  if (!social || cheers.has(id)) return;
  pending.add(id);
  clearTimeout(batch);
  batch = setTimeout(() => {
    const ids = [...pending];
    pending = new Set();
    void loadCheers(ids);
  }, 30);
}

/** [aantal, of jij het riep]; undefined zolang het nog niet geladen is. */
export function useCheer(id: string): readonly [number, boolean] | undefined {
  const value = useSyncExternalStore(
    (fn) => {
      cheerListeners.add(fn);
      return () => void cheerListeners.delete(fn);
    },
    () => cheers.get(id),
  );
  useEffect(() => {
    if (!value) want(id);
  }, [id, value]);
  return value;
}

/** Stinkerig roepen of intrekken; de knop verspringt meteen en springt terug als het niet lukt. */
export async function toggleCheer(id: string): Promise<void> {
  if (!social || !supabase?.member()) throw new SupabaseError(t('Log eerst in met Google.'));
  const before = cheers.get(id) ?? [0, false];
  const on = !before[1];
  cheers.set(id, [Math.max(0, before[0] + (on ? 1 : -1)), on]);
  emitCheers();
  try {
    await (on ? social.cheer(id) : social.uncheer(id));
  } catch (err) {
    cheers.set(id, before);
    emitCheers();
    throw err;
  }
}

/** De nieuwste recensies van iedereen, met een kopie van de eerste bladzijde voor een snelle start. */
const RECENT_KEY = 'a-point.recent';
export function cachedRecent(): Review[] | undefined {
  try {
    return (JSON.parse(localStorage.getItem(RECENT_KEY) ?? 'null') as { data: Review[] } | null)?.data;
  } catch {
    return undefined;
  }
}
export async function fetchRecent(before?: string): Promise<Review[]> {
  if (!social) throw new Error(t('Delen staat uit.'));
  const data = await social.recentReviews(before);
  if (!before)
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify({ data, at: Date.now() }));
    } catch {
      // Niet bewaren is niet erg.
    }
  return data;
}
