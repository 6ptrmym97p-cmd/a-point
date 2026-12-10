import { db, getSetting, setSetting } from '../../db/db';
import { createSupabase, type Supabase } from '../supabase';
import { localBackend, supabaseBackend, type Backend, type NewContribution } from './backend';
import type { Contribution } from './merge';
import { t } from '../../i18n';

/**
 * De gedeelde catalogus in de app: staat aan zodra er een Supabase-project is ingesteld (zie README).
 * Zonder instelling werkt alles zoals altijd en verschijnen de knoppen voor aanvullen niet.
 */
const env = import.meta.env;
/** De verbinding met Supabase, als die is ingesteld; ook voor inloggen en recensies (src/lib/social). */
export const supabase: Supabase | undefined =
  env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY ? createSupabase(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY) : undefined;
export const community: Backend | undefined = supabase
  ? supabaseBackend(supabase)
  : env.DEV && env.VITE_COMMUNITY === 'lokaal'
      ? localBackend()
      : undefined;
export const communityEnabled = !!community;

const HOUR = 60 * 60 * 1000;
let running: Promise<void> | undefined;

/** Haalt de goedgekeurde aanvullingen op (hooguit eens per uur, tenzij `force`) en bewaart ze voor offline. */
export function syncCommunity(force = false): Promise<void> {
  if (!community || (typeof navigator !== 'undefined' && !navigator.onLine)) return Promise.resolve();
  return (running ??= (async () => {
    try {
      if (!force && Date.now() - (await getSetting('community.syncedAt', 0)) < HOUR) return;
      const rows = await community.approved();
      const old = await db.community.toArray();
      const sig = (list: Contribution[]) => list.map((r) => r.id + r.updatedAt).sort().join();
      // Alleen schrijven als er iets veranderde: elke schrijfactie laat de lijsten opnieuw tekenen.
      if (sig(rows) !== sig(old))
        await db.transaction('rw', db.community, async () => {
          await db.community.clear();
          await db.community.bulkPut(rows);
        });
      await setSetting('community.syncedAt', Date.now());
      await refreshMine();
    } catch (err) {
      console.warn('Gedeelde catalogus niet bijgewerkt:', err);
    } finally {
      running = undefined;
    }
  })());
}

/** Werkt de stand van je eigen voorstellen bij (wacht, opgenomen, niet opgenomen). */
export async function refreshMine(): Promise<void> {
  if (!community) return;
  const mine = await db.myContributions.toArray();
  const open = mine.filter((m) => m.status === 'pending');
  if (!open.length) return;
  const fresh = new Map((await community.byIds(open.map((m) => m.id))).map((r) => [r.id, r]));
  await db.myContributions.bulkPut(open.map((m) => (fresh.has(m.id) ? { ...m, ...fresh.get(m.id)! } : m)));
}

/** Stuurt een voorstel in en onthoudt het, zodat je de stand kunt volgen. */
export async function submitContribution(c: NewContribution, label: string, cheeseId?: string): Promise<Contribution> {
  if (!community) throw new Error(t('De gedeelde catalogus staat uit.'));
  const row = await community.submit(c);
  await db.myContributions.put({ ...row, label, ...(cheeseId ? { cheeseId } : {}) });
  return row;
}

export async function withdrawContribution(id: string): Promise<void> {
  if (!community) return;
  await community.withdraw(id);
  await db.myContributions.delete(id);
}

/** Start bijwerken bij het openen van de app, als je weer online komt en als je terugkeert naar de app. */
export function startCommunitySync(): void {
  if (!community) return;
  syncCommunity();
  window.addEventListener('online', () => syncCommunity());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && syncCommunity());
}
