import { useSyncExternalStore } from 'react';
import { supabase } from '../community';
import { SupabaseError } from '../supabase';
import { setUnread } from '../unread';
import type { CheerNote } from './api';
import { social } from './index';

/**
 * Meldingen: wie er "Zo, dat ziet er stinkerig uit zeg!" riep bij jouw recensies (supabase/migrations/20261210120000_meldingen.sql).
 * We kijken bij het openen van de app, als je terugkomt en elke vijf minuten zolang de app openstaat. Wat je al zag,
 * onthouden we per account in deze browser.
 */
export interface Inbox {
  items: CheerNote[];
  /** Tijdstip van de nieuwste melding die je al zag. */
  seen: string;
}

const KEY = 'a-point.meldingen';
const EVERY = 5 * 60 * 1000;
const EMPTY: Inbox = { items: [], seen: '' };

let user: string | undefined;
let inbox: Inbox = EMPTY;
const listeners = new Set<() => void>();

function stored(userId: string): Inbox {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Inbox>;
    return all[userId] ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

function update(next: Inbox) {
  inbox = next;
  if (user) {
    try {
      // Alleen het huidige account: wie uitlogt of wisselt, laat geen namen van anderen achter.
      localStorage.setItem(KEY, JSON.stringify({ [user]: next }));
    } catch {
      // Opslag vol of uit: dan alleen voor deze sessie.
    }
  }
  setUnread(next.items.filter((n) => n.at > next.seen).length);
  for (const l of listeners) l();
}

function switchUser() {
  const now = supabase?.member()?.userId;
  if (now === user) return;
  user = now;
  if (!now) localStorage.removeItem(KEY);
  update(now ? stored(now) : EMPTY);
}

let running: Promise<void> | undefined;
export function refreshInbox(): Promise<void> {
  switchUser();
  if (!social || !user || running) return running ?? Promise.resolve();
  const forUser = user;
  return (running = social
    .myCheers()
    .then((items) => {
      if (user === forUser) update({ ...inbox, items });
    })
    .catch((err) => {
      // De migratie voor meldingen draaide nog niet: dan zijn er gewoon geen.
      if (!(err instanceof SupabaseError && (err.code === 'PGRST202' || err.status === 404))) console.warn('Meldingen niet opgehaald:', err);
    })
    .finally(() => (running = undefined)));
}

/** Alles gezien: het bolletje gaat weg. */
export function markInboxSeen(): void {
  const newest = inbox.items[0]?.at;
  if (newest && newest > inbox.seen) update({ ...inbox, seen: newest });
}

export function useInbox(): Inbox {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    () => inbox,
  );
}

export function startInbox(): void {
  if (!social || !supabase) return;
  refreshInbox();
  supabase.subscribe(() => {
    const before = user;
    switchUser();
    if (user && user !== before) refreshInbox();
  });
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refreshInbox());
  setInterval(() => document.visibilityState === 'visible' && refreshInbox(), EVERY);
}
