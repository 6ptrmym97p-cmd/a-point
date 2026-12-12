import type { ReactNode } from 'react';

/**
 * Vragen zoals confirm, prompt en alert, maar in een eigen blad (zie Sheet.tsx). Elke functie geeft een belofte met het antwoord.
 */

export interface Action {
  label: string;
  danger?: boolean;
  icon?: ReactNode;
}

export type Request = { id: number } & (
  | { kind: 'confirm'; title: string; text?: string; ok: string; danger?: boolean; done: (v: boolean) => void }
  | { kind: 'prompt'; title: string; text?: string; placeholder?: string; ok: string; danger?: boolean; done: (v: string | null) => void }
  | { kind: 'notice'; title: string; text?: string; done: () => void }
  | { kind: 'actions'; actions: Action[]; done: (i: number | null) => void }
);
type Ask = Request extends infer R ? (R extends Request ? Omit<R, 'id'> : never) : never;

let current: Request | null = null;
let count = 0;
const listeners = new Set<() => void>();

function show(r: Ask) {
  // Een nieuwe vraag sluit een vorige als "nee".
  if (current) cancel(current);
  current = { ...r, id: ++count } as Request;
  for (const l of listeners) l();
}

export function cancel(r: Request) {
  if (r.kind === 'confirm') r.done(false);
  else if (r.kind === 'prompt') r.done(null);
  else if (r.kind === 'actions') r.done(null);
  else r.done();
}

export function finish() {
  current = null;
  for (const l of listeners) l();
}

/** Ja of nee, met de actie als knop ("Verwijderen") en Annuleer eronder. */
export const ask = (o: { title: string; text?: string; ok: string; danger?: boolean }) =>
  new Promise<boolean>((done) => show({ kind: 'confirm', ...o, done }));

/** Een vraag met een tekstvak; null als je annuleert. */
export const askText = (o: { title: string; text?: string; placeholder?: string; ok: string; danger?: boolean }) =>
  new Promise<string | null>((done) => show({ kind: 'prompt', ...o, done }));

/** Een mededeling met één knop. */
export const tell = (title: string, text?: string) => new Promise<void>((done) => show({ kind: 'notice', title, text, done }));

/** Een rij acties onder elkaar (zoals het menu achter "…"); de index, of null als je annuleert. */
export const choose = (actions: Action[]) => new Promise<number | null>((done) => show({ kind: 'actions', actions, done }));

export const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const currentRequest = () => current;
