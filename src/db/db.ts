import Dexie, { type Table } from 'dexie';
import type { Contribution } from '../lib/community/merge';
import { normalizeKind } from '../lib/kind';
import type { CheeseReviews } from '../lib/social/api';
import type {
  Base,
  Cheese,
  Photo,
  Purchase,
  Setting,
  Shop,
  Tasting,
  UserCatalogEntry,
  WishItem,
} from './types';

export class KaasDB extends Dexie {
  cheeses!: Table<Cheese, string>;
  purchases!: Table<Purchase, string>;
  tastings!: Table<Tasting, string>;
  shops!: Table<Shop, string>;
  wishlist!: Table<WishItem, string>;
  userCatalog!: Table<UserCatalogEntry, string>;
  photos!: Table<Photo, string>;
  settings!: Table<Setting, string>;
  /** Goedgekeurde aanvullingen uit de gedeelde catalogus, voor offline (src/lib/community). */
  community!: Table<Contribution, string>;
  /** Je eigen voorstellen aan de gedeelde catalogus, met hun stand. */
  myContributions!: Table<Contribution & { label: string; cheeseId?: string }, string>;
  /** Recensies per kaas zoals laatst opgehaald, om ze ook offline te tonen. */
  reviewCache!: Table<{ key: string; data: CheeseReviews; fetchedAt: number }, string>;
  /** Welke proefmomenten als recensie gedeeld zijn, en welke versie (updatedAt) er online staat. */
  sharedReviews!: Table<{ id: string; syncedAt: number }, string>;
  /** Per rij de versie (updatedAt) die in je account staat; wat afwijkt, gaat bij de volgende sync mee (src/lib/sync). */
  syncMarks!: Table<SyncMark, string>;

  constructor() {
    super('a-point');
    this.version(1).stores({
      cheeses: 'id, name, updatedAt',
      purchases: 'id, cheeseId, shopId, date, updatedAt',
      tastings: 'id, cheeseId, purchaseId, date, updatedAt',
      shops: 'id, name, updatedAt',
      wishlist: 'id, updatedAt',
      userCatalog: 'id, name, updatedAt',
      photos: 'id, ownerId, updatedAt',
      settings: 'key',
    });
    this.version(2).stores({
      community: 'id',
      myContributions: 'id, createdAt',
    });
    this.version(3).stores({
      reviewCache: 'key',
      sharedReviews: 'id',
    });
    this.version(4).stores({
      syncMarks: 'key, tbl',
    });
    // Oude soorten (witte korst, gewassen korst) lezen als zachte kaas met die korst; bij de volgende keer opslaan blijft dat zo.
    this.cheeses.hook('reading', normalizeKind);
    this.userCatalog.hook('reading', normalizeKind);
  }
}

export const db = new KaasDB();

export type SyncTable = Exclude<keyof KaasDB, keyof Dexie | 'settings' | 'community' | 'myContributions' | 'reviewCache' | 'sharedReviews' | 'syncMarks'>;

export interface SyncMark {
  /** `${tbl}:${id}` */
  key: string;
  tbl: SyncTable;
  id: string;
  updatedAt: number;
}
export const SYNC_TABLES = [
  'cheeses',
  'purchases',
  'tastings',
  'shops',
  'wishlist',
  'userCatalog',
  'photos',
] as const satisfies readonly SyncTable[];

export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // randomUUID ontbreekt buiten een secure context (bv. http via het lokale netwerk).
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

type NewRow<T extends Base> = Omit<T, keyof Base>;

export async function create<T extends Base>(table: Table<T, string>, data: NewRow<T>): Promise<T> {
  const now = Date.now();
  const row = { ...data, id: newId(), createdAt: now, updatedAt: now } as T;
  await table.add(row);
  return row;
}

/** Vervangt de hele rij (velden die weg zijn, verdwijnen ook uit de database). */
export async function save<T extends Base>(table: Table<T, string>, row: T): Promise<void> {
  await table.put({ ...row, updatedAt: Date.now() });
}

export async function softDelete<T extends Base>(table: Table<T, string>, id: string): Promise<void> {
  const row = await table.get(id);
  if (!row) return;
  const now = Date.now();
  await table.put({ ...row, deletedAt: now, updatedAt: now });
}

export function alive<T extends Base>(rows: T[]): T[] {
  return rows.filter((r) => !r.deletedAt);
}

export async function deleteCheese(id: string): Promise<void> {
  await db.transaction('rw', [db.cheeses, db.purchases, db.tastings, db.photos], async () => {
    const purchases = await db.purchases.where('cheeseId').equals(id).toArray();
    const tastings = await db.tastings.where('cheeseId').equals(id).toArray();
    for (const p of purchases) await softDelete(db.purchases, p.id);
    for (const t of tastings) await softDelete(db.tastings, t.id);
    await db.photos.where('ownerId').anyOf([id, ...purchases.map((p) => p.id)]).delete();
    await softDelete(db.cheeses, id);
  });
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const s = await db.settings.get(key);
  return (s?.value as T) ?? fallback;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
}
