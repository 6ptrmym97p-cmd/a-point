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

/** Noodback-up vanaf het foutscherm: alle data als één JSON-bestand, foto's als data-URL. */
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
