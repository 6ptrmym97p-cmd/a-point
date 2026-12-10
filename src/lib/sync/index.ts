import { useSyncExternalStore } from 'react';
import { db, getSetting, setSetting, SYNC_TABLES } from '../../db/db';
import { supabase } from '../community';
import { forgetSync, pendingChanges, syncOnce, wipeDevice } from './engine';
import { supabaseRemote } from './remote';
import { t } from '../../i18n';

/**
 * Je kaasplank in je account: ingelogd met Google synchroniseert de app op de achtergrond met Supabase.
 * Na een wijziging (even later), bij openen, terugkeren naar de app, weer online komen en elke paar minuten.
 *
 * Een apparaat hoort bij één account (sync.owner). Staat er de kaasplank van een ander account, dan synchroniseren
 * we niet vanzelf: de gebruiker kiest of dit apparaat gewist wordt (zie takeOverDevice).
 */
export type SyncStatus =
  | { state: 'uit' }
  | { state: 'klaar'; at?: number }
  | { state: 'bezig'; at?: number }
  | { state: 'fout'; error: string; at?: number }
  | { state: 'ander-account' };

let status: SyncStatus = { state: 'uit' };
const listeners = new Set<() => void>();
function setStatus(s: SyncStatus) {
  status = s;
  listeners.forEach((l) => l());
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    () => status,
  );
}

let running: Promise<void> | undefined;
let again = false;

/** Nu synchroniseren. Loopt er al een, dan komt er direct daarna nog een (met de laatste wijzigingen). */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await runOnce();
      } while (again);
    } finally {
      running = undefined;
    }
  })();
  return running;
}

async function runOnce(): Promise<void> {
  const m = supabase?.member();
  if (!supabase || !m) return setStatus({ state: 'uit' });
  const owner = await getSetting<string | undefined>('sync.owner', undefined);
  if (owner && owner !== m.userId) return setStatus({ state: 'ander-account' });
  const at = await getSetting<number | undefined>('sync.at', undefined);
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    return setStatus({ state: 'fout', error: t('Geen verbinding. Je wijzigingen gaan mee zodra je weer online bent.'), at });
  setStatus({ state: 'bezig', at });
  try {
    // Eerste keer op dit apparaat: wat hier al stond (ook als gast) komt bij je account.
    if (!owner) await setSetting('sync.owner', m.userId);
    await syncOnce(supabaseRemote(supabase, m.userId));
    const now = Date.now();
    await setSetting('sync.at', now);
    setStatus({ state: 'klaar', at: now });
  } catch (err) {
    setStatus({ state: 'fout', error: (err as Error).message, at });
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
function schedule(ms = 2000) {
  if (!supabase?.member()) return;
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), ms);
}

let started = false;

/** Eén keer bij het opstarten (als Supabase is ingesteld). */
export function startAccountSync(): void {
  if (!supabase || started) return;
  started = true;
  // Elke wijziging aan de kaasplank: even later synchroniseren.
  for (const tbl of SYNC_TABLES) {
    const t = db.table(tbl);
    t.hook('creating', () => void schedule());
    t.hook('updating', () => void schedule());
    t.hook('deleting', () => void schedule());
  }
  let user = supabase.member()?.userId;
  supabase.subscribe(() => {
    const now = supabase!.member()?.userId;
    if (now === user) return;
    user = now;
    if (now) void syncNow();
    else setStatus({ state: 'uit' });
  });
  window.addEventListener('online', () => void syncNow());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void syncNow());
  setInterval(() => document.visibilityState === 'visible' && void syncNow(), 3 * 60 * 1000);
  if (user) void syncNow();
}

/** Op dit apparaat staat de kaasplank van een ander account: wissen en die van jezelf ophalen. */
export async function takeOverDevice(): Promise<void> {
  await wipeDevice();
  await syncNow();
}

/** Vóór uitloggen: alles nog bewaren. `saved` zegt of alles veilig in je account staat (dan wissen we dit apparaat). */
export async function prepareSignOut(): Promise<{ saved: boolean }> {
  await syncNow();
  if (status.state !== 'klaar') return { saved: false };
  return { saved: (await pendingChanges()).length === 0 };
}

/** Na uitloggen: de kaasplank van dit apparaat halen (hij staat in het account). */
export async function wipeAfterSignOut(): Promise<void> {
  await wipeDevice();
  setStatus({ state: 'uit' });
}

/** Bij account verwijderen: je foto's uit Storage. Daarna wist deleteAccount ook dit apparaat. */
export async function forgetAccount(): Promise<void> {
  const m = supabase?.member();
  if (supabase && m) await supabaseRemote(supabase, m.userId).removeAllPhotos();
  await forgetSync();
  setStatus({ state: 'uit' });
}
