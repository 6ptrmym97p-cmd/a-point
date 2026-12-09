import type { Table } from 'dexie';
import { db, getSetting, setSetting, SYNC_TABLES, type SyncMark, type SyncTable } from '../../db/db';
import type { Base, Photo } from '../../db/types';

/**
 * De kaasplank synchroniseren met je account. De app werkt altijd eerst op het toestel; dit loopt erachteraan.
 *
 * - Per rij wint de nieuwste versie (updatedAt), zowel hier als in de database (sync_push).
 * - syncMarks onthoudt per rij welke versie in je account staat. Wat daarvan afwijkt, gaat mee bij push;
 *   een merk zonder rij betekent dat de rij hier is verwijderd: dan gaat er een verwijdering mee.
 * - Ophalen gaat vanaf de laatste rev (sync.cursor), zodat alleen nieuwe wijzigingen komen.
 * - Foto's: de rij gaat zonder blob; het plaatje zelf staat in Storage (upload/download).
 */
export interface RemoteRow {
  tbl: SyncTable;
  id: string;
  data: Record<string, unknown>;
  updatedAt: number;
  deleted: boolean;
}

export interface Remote {
  push(rows: RemoteRow[]): Promise<number>;
  pull(since: number): Promise<{ rows: RemoteRow[]; last: number; more: boolean }>;
  upload(id: string, blob: Blob): Promise<void>;
  /** Het plaatje van een foto, of undefined als het er (nog) niet is. */
  download(id: string): Promise<Blob | undefined>;
}

const BATCH = 200;
/** Ruim onder de grens van de database (20.000 tekens per rij). */
const MAX_ROW = 19_000;

const markKey = (tbl: SyncTable, id: string) => `${tbl}:${id}`;
const table = (tbl: SyncTable) => db[tbl] as unknown as Table<Base, string>;

/** Rijen die afwijken van wat in je account staat, plus verwijderingen. */
export async function pendingChanges(): Promise<{ row: RemoteRow; blob?: Blob }[]> {
  const out: { row: RemoteRow; blob?: Blob }[] = [];
  for (const tbl of SYNC_TABLES) {
    const [rows, marks] = await Promise.all([table(tbl).toArray(), db.syncMarks.where('tbl').equals(tbl).toArray()]);
    const known = new Map(marks.map((m) => [m.id, m.updatedAt]));
    for (const r of rows) {
      if (known.get(r.id) === r.updatedAt) continue;
      let data: Record<string, unknown> = { ...r };
      let blob: Blob | undefined;
      if (tbl === 'photos') {
        const { blob: b, ...rest } = r as Photo;
        data = rest;
        blob = r.deletedAt ? undefined : b;
      }
      if (JSON.stringify(data).length > MAX_ROW) {
        console.warn(`Rij ${tbl}/${r.id} is te groot om te bewaren.`);
        continue;
      }
      out.push({ row: { tbl, id: r.id, data, updatedAt: r.updatedAt, deleted: !!r.deletedAt }, blob });
    }
    // Wel een merk, geen rij meer: hier verwijderd (zoals foto's). Dat moet ook in je account.
    const present = new Set(rows.map((r) => r.id));
    for (const m of marks)
      if (!present.has(m.id)) out.push({ row: { tbl, id: m.id, data: {}, updatedAt: Math.max(Date.now(), m.updatedAt + 1), deleted: true } });
  }
  return out;
}

/** Stuurt wat hier veranderde naar je account. Geeft het aantal verstuurde rijen. */
export async function pushChanges(remote: Remote): Promise<number> {
  const changes = await pendingChanges();
  for (let i = 0; i < changes.length; i += BATCH) {
    const batch = changes.slice(i, i + BATCH);
    // Eerst de plaatjes: een foto-rij zonder plaatje in Storage heeft een ander apparaat niets aan.
    for (const c of batch) if (c.blob) await remote.upload(c.row.id, c.blob);
    await remote.push(batch.map((c) => c.row));
    await db.transaction('rw', db.syncMarks, async () => {
      for (const { row } of batch) {
        const key = markKey(row.tbl, row.id);
        if (row.deleted && !Object.keys(row.data).length) await db.syncMarks.delete(key);
        else await db.syncMarks.put({ key, tbl: row.tbl, id: row.id, updatedAt: row.updatedAt } satisfies SyncMark);
      }
    });
  }
  return changes.length;
}

/** Haalt op wat er in je account veranderde (op andere apparaten) en zet het hier neer. Geeft het aantal. */
export async function pullChanges(remote: Remote): Promise<number> {
  let since = await getSetting('sync.cursor', 0);
  let applied = 0;
  for (;;) {
    const page = await remote.pull(since);
    for (const r of page.rows) if (await apply(remote, r)) applied++;
    // Pas na de hele pagina verder: gaat er halverwege iets mis, dan komt de pagina gewoon nog een keer.
    since = page.last;
    await setSetting('sync.cursor', since);
    if (!page.more) return applied;
  }
}

async function apply(remote: Remote, r: RemoteRow): Promise<boolean> {
  if (!(SYNC_TABLES as readonly string[]).includes(r.tbl)) return false;
  const t = table(r.tbl);
  const key = markKey(r.tbl, r.id);
  const local = await t.get(r.id);
  if (local && local.updatedAt >= r.updatedAt) {
    // Hier even nieuw of nieuwer: dat gaat bij de volgende push mee (of staat er al).
    if (local.updatedAt === r.updatedAt) await db.syncMarks.put({ key, tbl: r.tbl, id: r.id, updatedAt: r.updatedAt });
    return false;
  }
  if (r.deleted) {
    await db.transaction('rw', [t, db.syncMarks], async () => {
      await t.delete(r.id);
      await db.syncMarks.delete(key);
    });
    return !!local;
  }
  let row = r.data as unknown as Base;
  if (r.tbl === 'photos') {
    const blob = await remote.download(r.id);
    // Het plaatje is er (nog) niet: overslaan. Het apparaat dat de foto maakte, stuurt het bij zijn volgende sync.
    if (!blob) return false;
    row = { ...row, blob } as Photo;
  }
  await db.transaction('rw', [t, db.syncMarks], async () => {
    await t.put(row);
    await db.syncMarks.put({ key, tbl: r.tbl, id: r.id, updatedAt: r.updatedAt });
  });
  return true;
}

/** Eerst ophalen, dan versturen: zo beslist "nieuwste wint" met alles erbij. */
export async function syncOnce(remote: Remote): Promise<{ pulled: number; pushed: number }> {
  const pulled = await pullChanges(remote);
  const pushed = await pushChanges(remote);
  return { pulled, pushed };
}

/** Alles van dit apparaat halen: de kaasplank en wat de sync onthoudt. */
export async function wipeDevice(): Promise<void> {
  const tables = [...SYNC_TABLES.map(table), db.syncMarks, db.sharedReviews, db.reviewCache];
  await db.transaction('rw', tables, async () => {
    for (const t of tables) await t.clear();
  });
  await forgetSync();
}

/** Deze kaasplank hoort bij geen account meer (na uitloggen met wissen, of account verwijderen). */
export async function forgetSync(): Promise<void> {
  await db.syncMarks.clear();
  await db.settings.bulkDelete(['sync.owner', 'sync.cursor', 'sync.at']);
}
