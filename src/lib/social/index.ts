import { useSyncExternalStore } from 'react';
import { db, getSetting, setSetting } from '../../db/db';
import { supabase } from '../community';
import { SupabaseError } from '../supabase';
import { socialApi, type CheeseReviews, type Feed, type Profile } from './api';
import { cheeseKeyOf, toReviewRow } from './review';

/**
 * Het sociale deel: inloggen met Google, een weergavenaam, en proefmomenten delen als recensie.
 * Staat aan zodra Supabase is ingesteld (zie README, "Recensies"). Alles blijft local-first: je proefmomenten
 * staan in deze browser; wat je deelt, gaat op de achtergrond naar Supabase zodra er verbinding is.
 */
export const social = supabase ? socialApi(supabase) : undefined;
export const socialEnabled = !!social;

export type AccountState =
  | { status: 'uit' }
  | { status: 'gast'; error?: string }
  | { status: 'bezig' }
  | { status: 'fout'; error: string }
  | { status: 'naam-kiezen'; email?: string }
  | { status: 'lid'; profile: Profile; email?: string };

const PROFILE_KEY = 'a-point.profiel';

/** Het profiel van wie hier ingelogd is; null als die nog geen naam koos, undefined als we het nog niet weten. */
let known: { userId: string; profile: Profile | null } | undefined = (() => {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null') as Profile | null;
    return p ? { userId: p.userId, profile: p } : undefined;
  } catch {
    return undefined;
  }
})();
let profileError: string | undefined;
let loadingFor: string | undefined;

const listeners = new Set<() => void>();
let snapshot: AccountState = { status: 'uit' };
let snapshotKey = '';

function compute(): AccountState {
  if (!supabase) return { status: 'uit' };
  const login = supabase.login();
  if (login.busy) return { status: 'bezig' };
  const m = supabase.member();
  if (!m) return { status: 'gast', error: login.error };
  if (known?.userId === m.userId) return known.profile ? { status: 'lid', profile: known.profile, email: m.email } : { status: 'naam-kiezen', email: m.email };
  if (profileError) return { status: 'fout', error: profileError };
  return { status: 'bezig' };
}

function notify() {
  const next = compute();
  const key = JSON.stringify(next);
  if (key !== snapshotKey) {
    snapshot = next;
    snapshotKey = key;
  }
  for (const l of listeners) l();
}
snapshot = compute();
snapshotKey = JSON.stringify(snapshot);

function remember(userId: string, profile: Profile | null) {
  known = { userId, profile };
  profileError = undefined;
  if (profile) localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  else localStorage.removeItem(PROFILE_KEY);
}

/** Haalt je profiel op (na inloggen, bij het openen van de app). Offline houden we het bewaarde. */
export async function refreshProfile(): Promise<void> {
  const m = supabase?.member();
  if (!social || !m || loadingFor === m.userId) return;
  loadingFor = m.userId;
  try {
    remember(m.userId, await social.myProfile());
  } catch (err) {
    // Uitgelogd elders (verversen geweigerd): dan is er geen lid meer. Anders tonen we de fout alleen als we niets hebben.
    if (known?.userId !== m.userId) profileError = (err as Error).message;
  } finally {
    loadingFor = undefined;
    notify();
  }
}

let lastUser = supabase?.member()?.userId;
supabase?.subscribe(() => {
  const user = supabase!.member()?.userId;
  if (user !== lastUser) {
    lastUser = user;
    if (user) refreshProfile().then(() => (syncReviews(), refreshFollowing()));
    emitFollowing();
  }
  notify();
});

export function useAccount(): AccountState {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    () => snapshot,
  );
}

export async function signIn(): Promise<void> {
  supabase?.clearLoginError();
  await supabase?.signInWithGoogle('#/account');
}

/** Een naam kiezen of wijzigen. Daarna gaat wat je al wilde delen alsnog online. */
export async function chooseName(name: string, listed = true): Promise<void> {
  const m = supabase?.member();
  if (!social || !m) throw new SupabaseError('Log eerst in met Google.');
  const profile = known?.userId === m.userId && known.profile ? await social.renameProfile(name) : await social.createProfile(name, listed);
  remember(m.userId, profile);
  notify();
  syncReviews();
}

/** In de lijst met proevers staan (vindbaar voor anderen), of niet. */
export async function setListed(listed: boolean): Promise<void> {
  const m = supabase?.member();
  if (!social || !m) throw new SupabaseError('Log eerst in met Google.');
  remember(m.userId, await social.setListed(listed));
  notify();
}

/** Uitloggen. Je gedeelde recensies blijven staan; je proefmomenten in deze app ook. */
export async function signOut(everywhere = false): Promise<void> {
  await supabase?.signOut(everywhere);
  known = undefined;
  localStorage.removeItem(PROFILE_KEY);
  forgetFollowing();
  notify();
}

/**
 * Account weg: profiel, recensies, volgen en je bewaarde kaasplank (met foto's) online weg; hier stopt het delen.
 * Wat op dit apparaat staat, blijft gewoon in de app.
 */
export async function deleteAccount(): Promise<'alles' | 'profiel'> {
  if (!social) throw new Error('Delen staat uit.');
  // Eerst de foto's: Storage ruimt de database niet zelf op.
  await import('../sync').then((m) => m.forgetAccount());
  const result = await social.deleteAccount();
  await db.transaction('rw', db.tastings, db.sharedReviews, db.reviewCache, async () => {
    await db.tastings.filter((t) => !!t.shared).modify({ shared: false });
    await db.sharedReviews.clear();
    await db.reviewCache.clear();
  });
  known = undefined;
  localStorage.removeItem(PROFILE_KEY);
  forgetFollowing();
  notify();
  return result;
}

// ── Volgen ──────────────────────────────────────────────────────────────────────────────────────────────────

const FOLLOWING_KEY = 'a-point.volgend';
const FEED_KEY = 'a-point.tijdlijn';
const NOBODY: ReadonlySet<string> = new Set();

/** Wie je volgt (ids), bewaard voor offline en om knoppen meteen goed te tonen. */
let following: { userId: string; ids: string[] } | undefined = (() => {
  try {
    return JSON.parse(localStorage.getItem(FOLLOWING_KEY) ?? 'null') ?? undefined;
  } catch {
    return undefined;
  }
})();
const followListeners = new Set<() => void>();
let followSnapshot: ReadonlySet<string> = NOBODY;

function emitFollowing() {
  const me = supabase?.member()?.userId;
  followSnapshot = following && following.userId === me ? new Set(following.ids) : NOBODY;
  for (const l of followListeners) l();
}
emitFollowing();

function storeFollowing(userId: string, ids: Iterable<string>) {
  following = { userId, ids: [...ids] };
  localStorage.setItem(FOLLOWING_KEY, JSON.stringify(following));
  emitFollowing();
}

function forgetFollowing() {
  following = undefined;
  localStorage.removeItem(FOLLOWING_KEY);
  localStorage.removeItem(FEED_KEY);
  emitFollowing();
}

/** Haalt op wie je volgt. Offline (of zonder de migratie voor volgen) houden we wat we hadden. */
export async function refreshFollowing(): Promise<void> {
  const m = supabase?.member();
  if (!social || !m) return;
  try {
    storeFollowing(m.userId, await social.myFollowing());
  } catch (err) {
    console.warn('Volgend niet opgehaald:', err);
  }
}

/** De ids van wie jij volgt (leeg zonder inlog). */
export function useFollowing(): ReadonlySet<string> {
  return useSyncExternalStore(
    (fn) => {
      followListeners.add(fn);
      return () => void followListeners.delete(fn);
    },
    () => followSnapshot,
  );
}

/** Volgen of ontvolgen; de knop verspringt meteen en springt terug als het niet lukt. */
export async function setFollow(userId: string, on: boolean): Promise<void> {
  const m = supabase?.member();
  if (!social || !m) throw new SupabaseError('Log eerst in met Google.');
  const before = new Set(followSnapshot);
  const next = new Set(before);
  if (on) next.add(userId);
  else next.delete(userId);
  storeFollowing(m.userId, next);
  try {
    await (on ? social.follow(userId) : social.unfollow(userId));
  } catch (err) {
    storeFollowing(m.userId, before);
    throw err;
  }
}

/** De laatst opgehaalde eerste bladzijde van de tab Volgend, voor offline. */
export function cachedFeed(): { data: Feed; fetchedAt: number } | undefined {
  try {
    const c = JSON.parse(localStorage.getItem(FEED_KEY) ?? 'null') as { userId: string; data: Feed; fetchedAt: number } | null;
    return c && c.userId === supabase?.member()?.userId ? { data: c.data, fetchedAt: c.fetchedAt } : undefined;
  } catch {
    return undefined;
  }
}

/** Recensies van wie je volgt; zonder `before` de nieuwste (en die bewaren we). */
export async function fetchFeed(before?: string): Promise<Feed> {
  if (!social) throw new Error('Delen staat uit.');
  const data = await social.feed(before);
  const userId = supabase?.member()?.userId;
  if (!before && userId) localStorage.setItem(FEED_KEY, JSON.stringify({ userId, data, fetchedAt: Date.now() }));
  return data;
}

// ── Recensies per kaas, met een kopie voor offline ──────────────────────────────────────────────────────────

const changed = new Set<(key: string) => void>();
/** Laat het weten als recensies van een kaas veranderden (na delen of intrekken). */
export function onReviewsChanged(fn: (key: string) => void): () => void {
  changed.add(fn);
  return () => void changed.delete(fn);
}

export async function cachedReviews(key: string): Promise<{ data: CheeseReviews; fetchedAt: number } | undefined> {
  return db.reviewCache.get(key);
}

export async function fetchReviews(key: string): Promise<CheeseReviews> {
  if (!social) throw new Error('Delen staat uit.');
  const data = await social.cheeseReviews(key);
  await db.reviewCache.put({ key, data, fetchedAt: Date.now() });
  return data;
}

// ── Delen op de achtergrond ─────────────────────────────────────────────────────────────────────────────────

export const SHARE_DEFAULT = 'social.shareDefault';
export const shareDefault = () => getSetting<boolean | undefined>(SHARE_DEFAULT, undefined);
export const setShareDefault = (v: boolean) => setSetting(SHARE_DEFAULT, v);

let syncing: Promise<void> | undefined;
let syncError: string | undefined;
export const lastSyncError = () => syncError;

/**
 * Zet gedeelde proefmomenten online en trekt in wat niet meer gedeeld is (of verwijderd). Werkt per proefmoment
 * met de versie (updatedAt), zodat alleen veranderingen over de lijn gaan. Zonder verbinding: later opnieuw.
 */
export function syncReviews(): Promise<void> {
  if (!social || known?.userId !== supabase?.member()?.userId || !known?.profile) return Promise.resolve();
  if (typeof navigator !== 'undefined' && !navigator.onLine) return Promise.resolve();
  return (syncing ??= (async () => {
    const keys = new Set<string>();
    syncError = undefined;
    try {
      const [tastings, markers] = await Promise.all([db.tastings.toArray(), db.sharedReviews.toArray()]);
      const synced = new Map(markers.map((m) => [m.id, m.syncedAt]));
      const wanted = tastings.filter((t) => t.shared && !t.deletedAt);
      for (const t of wanted) {
        if (synced.get(t.id) === t.updatedAt) continue;
        const cheese = await db.cheeses.get(t.cheeseId);
        if (!cheese || cheese.deletedAt) continue;
        const purchase = t.purchaseId ? await db.purchases.get(t.purchaseId) : undefined;
        const row = toReviewRow(t, cheese, purchase ? [purchase] : []);
        if (!row) continue;
        try {
          await social.upsertReview(row);
          await db.sharedReviews.put({ id: t.id, syncedAt: t.updatedAt });
          keys.add(row.cheese_key);
        } catch (err) {
          if (err instanceof SupabaseError && err.status === undefined) throw err;
          syncError = (err as Error).message;
        }
      }
      const wantedIds = new Set(wanted.map((t) => t.id));
      for (const m of markers) {
        if (wantedIds.has(m.id)) continue;
        await social.deleteReview(m.id);
        await db.sharedReviews.delete(m.id);
        const t = tastings.find((x) => x.id === m.id);
        const cheese = t && (await db.cheeses.get(t.cheeseId));
        const key = cheese && cheeseKeyOf(cheese);
        if (key) keys.add(key);
      }
    } catch (err) {
      syncError = (err as Error).message;
      console.warn('Recensies niet bijgewerkt:', err);
    } finally {
      syncing = undefined;
      for (const key of keys) for (const fn of changed) fn(key);
    }
  })());
}

/** Bij het openen van de app, als je weer online komt en als je terugkeert naar de app. */
export function startSocialSync(): void {
  if (!social) return;
  if (supabase?.member()) refreshProfile().then(() => (syncReviews(), refreshFollowing()));
  window.addEventListener('online', () => syncReviews());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && syncReviews());
  // Oude kopieën van recensies opruimen.
  const month = Date.now() - 30 * 24 * 60 * 60 * 1000;
  db.reviewCache
    .filter((r) => r.fetchedAt < month)
    .delete()
    .catch(() => undefined);
}
