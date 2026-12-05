import { db, SYNC_TABLES } from '../db/db';
import type { Base, Photo } from '../db/types';
import { today } from './format';

const APP = 'a-point';
const VERSION = 1;

type PhotoJson = Omit<Photo, 'blob'> & { blob: string };

interface Backup {
  app: typeof APP;
  version: number;
  exportedAt: string;
  tables: Record<string, Base[]>;
}

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

async function dataUrlToBlob(url: string): Promise<Blob> {
  return (await fetch(url)).blob();
}

/** Alle data als één JSON-bestand, foto's als data-URL. Verwijderde rijen gaan mee voor latere synchronisatie. */
export async function exportBackup(): Promise<File> {
  const tables: Backup['tables'] = {};
  for (const name of SYNC_TABLES) {
    const rows = (await db[name].toArray()) as Base[];
    tables[name] =
      name === 'photos'
        ? await Promise.all((rows as Photo[]).map(async (p) => ({ ...p, blob: await blobToDataUrl(p.blob) }) as PhotoJson))
        : rows;
  }
  const backup: Backup = { app: APP, version: VERSION, exportedAt: new Date().toISOString(), tables };
  return new File([JSON.stringify(backup)], `a-point-backup-${today()}.json`, { type: 'application/json' });
}

/** Op iPhone via het deelmenu (bewaar in Bestanden), anders als download. */
export async function saveBackup(file: File): Promise<void> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'à point back-up' });
      return;
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface ImportResult {
  added: number;
  updated: number;
  skipped: number;
}

/** Voegt samen: per rij wint de nieuwste versie (updatedAt). Niets wordt gewist. */
export async function importBackup(file: File): Promise<ImportResult> {
  let data: Backup;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('Dit is geen geldig JSON-bestand.');
  }
  if (data?.app !== APP || typeof data.tables !== 'object') throw new Error('Dit is geen back-up van à point.');
  if (data.version > VERSION) throw new Error('Deze back-up komt uit een nieuwere versie van de app.');

  const result: ImportResult = { added: 0, updated: 0, skipped: 0 };
  for (const name of SYNC_TABLES) {
    const rows = data.tables[name];
    if (!Array.isArray(rows)) continue;
    const table = db[name] as unknown as import('dexie').Table<Base, string>;
    for (const raw of rows) {
      if (typeof raw?.id !== 'string' || typeof raw.updatedAt !== 'number') {
        result.skipped++;
        continue;
      }
      const existing = await table.get(raw.id);
      if (existing && existing.updatedAt >= raw.updatedAt) {
        result.skipped++;
        continue;
      }
      const row = name === 'photos' ? { ...raw, blob: await dataUrlToBlob((raw as unknown as PhotoJson).blob) } : raw;
      await table.put(row);
      if (existing) result.updated++;
      else result.added++;
    }
  }
  return result;
}
