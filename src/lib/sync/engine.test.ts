import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { create, db, getSetting, save, softDelete } from '../../db/db';
import type { Photo } from '../../db/types';
import { pendingChanges, pullChanges, pushChanges, syncOnce, wipeDevice, type Remote, type RemoteRow } from './engine';

/** Een account in het geheugen dat zich gedraagt als sync_push/sync_pull: nieuwste wint, rev per wijziging. */
function fakeAccount(pageSize = 2) {
  const rows = new Map<string, RemoteRow & { rev: number }>();
  const blobs = new Map<string, Blob>();
  const pushed: RemoteRow[][] = [];
  let rev = 0;
  const remote: Remote = {
    async push(batch) {
      pushed.push(batch);
      let n = 0;
      for (const r of batch) {
        const k = `${r.tbl}:${r.id}`;
        const old = rows.get(k);
        if (old && old.updatedAt >= r.updatedAt) continue;
        rows.set(k, { ...r, data: r.deleted ? {} : JSON.parse(JSON.stringify(r.data)), rev: ++rev });
        n++;
      }
      return n;
    },
    async pull(since) {
      const list = [...rows.values()].filter((r) => r.rev > since).sort((a, b) => a.rev - b.rev);
      const page = list.slice(0, pageSize);
      return { rows: page.map(({ rev: _r, ...r }) => r), last: page.at(-1)?.rev ?? since, more: list.length > pageSize };
    },
    async upload(id, blob) {
      blobs.set(id, blob);
    },
    async download(id) {
      return blobs.get(id);
    },
  };
  return { remote, rows, blobs, pushed, edit: (r: RemoteRow) => rows.set(`${r.tbl}:${r.id}`, { ...r, rev: ++rev }) };
}

const photo = (ownerId: string): Omit<Photo, 'id' | 'createdAt' | 'updatedAt'> => ({
  ownerType: 'cheese',
  ownerId,
  kind: 'kaas',
  blob: new Blob(['jpeg'], { type: 'image/jpeg' }),
  width: 10,
  height: 10,
});

beforeEach(async () => {
  await wipeDevice();
});

describe('versturen', () => {
  it('alles wat nieuw is gaat mee, de tweede keer niets meer', async () => {
    const account = fakeAccount();
    const c = await create(db.cheeses, { name: 'Comté' });
    await create(db.tastings, { cheeseId: c.id, date: '2026-12-01', rating: 4, tags: [], pairing: [] });
    expect(await pushChanges(account.remote)).toBe(2);
    expect([...account.rows.keys()]).toEqual(expect.arrayContaining([`cheeses:${c.id}`, expect.stringMatching(/^tastings:/)]));
    expect(await pushChanges(account.remote)).toBe(0);
  });

  it('alleen wat veranderde, ook een verwijdering (zacht: als rij, hard: als merk zonder rij)', async () => {
    const account = fakeAccount();
    const a = await create(db.cheeses, { name: 'Comté' });
    const b = await create(db.cheeses, { name: 'Beaufort' });
    const f = await create(db.photos, photo(a.id));
    await pushChanges(account.remote);
    expect(account.blobs.has(f.id)).toBe(true);
    expect(account.rows.get(`photos:${f.id}`)?.data).not.toHaveProperty('blob');

    await new Promise((r) => setTimeout(r, 2));
    await save(db.cheeses, { ...a, name: 'Comté 24 maanden' });
    await softDelete(db.cheeses, b.id);
    await db.photos.delete(f.id);
    const sent = (await pendingChanges()).map((c) => [c.row.tbl, c.row.id, c.row.deleted]);
    expect(sent).toHaveLength(3);
    expect(sent).toEqual(
      expect.arrayContaining([
        ['cheeses', a.id, false],
        ['cheeses', b.id, true],
        ['photos', f.id, true],
      ]),
    );
    await pushChanges(account.remote);
    expect(account.rows.get(`cheeses:${a.id}`)?.data.name).toBe('Comté 24 maanden');
    expect(account.rows.get(`photos:${f.id}`)?.deleted).toBe(true);
    expect(await pendingChanges()).toEqual([]);
  });
});

describe('ophalen', () => {
  it('een nieuw apparaat haalt alles op, foto’s met plaatje, per pagina', async () => {
    const account = fakeAccount(2);
    const c = await create(db.cheeses, { name: 'Comté' });
    await create(db.purchases, { cheeseId: c.id, date: '2026-12-01' });
    const f = await create(db.photos, photo(c.id));
    await pushChanges(account.remote);

    await wipeDevice();
    expect(await db.cheeses.count()).toBe(0);
    expect(await pullChanges(account.remote)).toBe(3);
    expect((await db.cheeses.get(c.id))?.name).toBe('Comté');
    expect(await (await db.photos.get(f.id))!.blob.text()).toBe('jpeg');
    expect(await getSetting('sync.cursor', 0)).toBe(3);
    // Wat net binnenkwam, hoeft niet terug.
    expect(await pendingChanges()).toEqual([]);
  });

  it('nieuwste wint: nieuwer in het account komt hier, nieuwer hier blijft en gaat mee', async () => {
    const account = fakeAccount();
    const a = await create(db.cheeses, { name: 'Comté' });
    const b = await create(db.cheeses, { name: 'Beaufort' });
    await pushChanges(account.remote);

    account.edit({ tbl: 'cheeses', id: a.id, data: { ...a, name: 'Comté (ander apparaat)', updatedAt: a.updatedAt + 1000 }, updatedAt: a.updatedAt + 1000, deleted: false });
    account.edit({ tbl: 'cheeses', id: b.id, data: { ...b, name: 'Beaufort (oud)', updatedAt: b.updatedAt + 1 }, updatedAt: b.updatedAt + 1, deleted: false });
    await save(db.cheeses, { ...b, name: 'Beaufort (hier)', updatedAt: 0 });
    const local = (await db.cheeses.get(b.id))!;
    await db.cheeses.put({ ...local, updatedAt: b.updatedAt + 5000 });

    await syncOnce(account.remote);
    expect((await db.cheeses.get(a.id))?.name).toBe('Comté (ander apparaat)');
    expect((await db.cheeses.get(b.id))?.name).toBe('Beaufort (hier)');
    expect(account.rows.get(`cheeses:${b.id}`)?.data.name).toBe('Beaufort (hier)');
  });

  it('verwijderd op een ander apparaat: hier ook weg', async () => {
    const account = fakeAccount();
    const c = await create(db.cheeses, { name: 'Comté' });
    await pushChanges(account.remote);
    await pullChanges(account.remote);
    account.edit({ tbl: 'cheeses', id: c.id, data: {}, updatedAt: c.updatedAt + 1, deleted: true });
    await pullChanges(account.remote);
    expect(await db.cheeses.get(c.id)).toBeUndefined();
    expect(await pendingChanges()).toEqual([]);
  });

  it('een foto zonder plaatje in het account slaan we over', async () => {
    const account = fakeAccount();
    account.edit({ tbl: 'photos', id: 'f1', data: { id: 'f1', ownerId: 'x', updatedAt: 5 }, updatedAt: 5, deleted: false });
    expect(await pullChanges(account.remote)).toBe(0);
    expect(await db.photos.count()).toBe(0);
  });
});
