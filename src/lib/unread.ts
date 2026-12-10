import { useSyncExternalStore } from 'react';

/**
 * Hoeveel nieuwe meldingen er zijn, voor het bolletje bij Profiel. Los van lib/social, zodat de tabbalk die module niet
 * meteen hoeft te laden; lib/social/inbox.ts werkt het bij.
 */
let unread = 0;
const listeners = new Set<() => void>();

export function setUnread(n: number): void {
  if (n === unread) return;
  unread = n;
  for (const l of listeners) l();
}

export function useUnread(): number {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    () => unread,
  );
}
