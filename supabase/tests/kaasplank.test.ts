/**
 * Je kaasplank in je account (20261209140000_kaasplank.sql): alleen jij komt bij je eigen rijen, per rij wint de
 * nieuwste versie, verwijderen gaat mee naar andere apparaten en foto's staan in je eigen map.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { A, ANON, as, B, freshDatabase, pg } from './pg';

type Pulled = { rows: { tbl: string; id: string; data: Record<string, unknown>; updatedAt: number; deleted: boolean }[]; last: number; more: boolean };

const row = (id: string, updatedAt: number, data: Record<string, unknown> = {}, tbl = 'cheeses', deleted = false) => ({
  tbl,
  id,
  updatedAt,
  deleted,
  data: { id, updatedAt, ...data },
});
const push = async (user: string | null, rows: object[]) =>
  (await as<{ n: number }>(user, 'select public.sync_push($1) as n', [JSON.stringify(rows)]))[0].n;
const pull = async (user: string | null, since = 0, limit = 500) =>
  (await as<{ r: Pulled }>(user, 'select public.sync_pull($1, $2) as r', [since, limit]))[0].r;

beforeEach(freshDatabase);

describe('bewaren en ophalen', () => {
  it('wat je bewaart, haal je op een ander apparaat weer op; een ander ziet het niet', async () => {
    expect(await push(A, [row('k1', 100, { name: 'Comté' }), row('p1', 100, { cheeseId: 'k1' }, 'purchases')])).toBe(2);
    const mine = await pull(A);
    expect(mine.rows.map((r) => [r.tbl, r.id, r.data.name])).toEqual([
      ['cheeses', 'k1', 'Comté'],
      ['purchases', 'p1', undefined],
    ]);
    expect(mine.more).toBe(false);
    expect((await pull(B)).rows).toEqual([]);
    // Verder ophalen vanaf de laatste rev: niets nieuws.
    expect((await pull(A, mine.last)).rows).toEqual([]);
  });

  it('per rij wint de nieuwste versie; een oudere of even oude wordt genegeerd', async () => {
    await push(A, [row('k1', 200, { name: 'Nieuw' })]);
    const { last } = await pull(A);
    expect(await push(A, [row('k1', 100, { name: 'Oud' })])).toBe(0);
    expect(await push(A, [row('k1', 200, { name: 'Gelijk' })])).toBe(0);
    expect((await pull(A, last)).rows).toEqual([]);
    expect(await push(A, [row('k1', 300, { name: 'Nieuwer' })])).toBe(1);
    expect((await pull(A, last)).rows.map((r) => r.data.name)).toEqual(['Nieuwer']);
  });

  it('dubbel in één keer: de nieuwste telt', async () => {
    await push(A, [row('k1', 100, { name: 'Een' }), row('k1', 300, { name: 'Drie' }), row('k1', 200, { name: 'Twee' })]);
    expect((await pull(A)).rows.map((r) => r.data.name)).toEqual(['Drie']);
  });

  it('verwijderen gaat mee, zonder de oude gegevens', async () => {
    await push(A, [row('f1', 100, { width: 800 }, 'photos')]);
    const { last } = await pull(A);
    await push(A, [row('f1', 200, { width: 800 }, 'photos', true)]);
    expect((await pull(A, last)).rows).toEqual([{ tbl: 'photos', id: 'f1', data: {}, updatedAt: 200, deleted: true }]);
  });

  it('bladeren: per pagina, oudste wijziging eerst', async () => {
    await push(A, Array.from({ length: 5 }, (_, i) => row(`k${i}`, 100 + i)));
    const first = await pull(A, 0, 2);
    expect(first.rows.map((r) => r.id)).toEqual(['k0', 'k1']);
    expect(first.more).toBe(true);
    const second = await pull(A, first.last, 2);
    expect(second.rows.map((r) => r.id)).toEqual(['k2', 'k3']);
    const third = await pull(A, second.last, 2);
    expect(third.rows.map((r) => r.id)).toEqual(['k4']);
    expect(third.more).toBe(false);
  });
});

describe('afgeschermd', () => {
  it('zonder Google-account geen toegang', async () => {
    await expect(push(null, [row('k1', 1)])).rejects.toThrow(/permission denied/);
    await expect(push(ANON, [row('k1', 1)])).rejects.toThrow('Log eerst in met Google.');
    await expect(pull(ANON)).rejects.toThrow('Log eerst in met Google.');
  });

  it('de tabel zelf is niet te lezen of te schrijven, ook niet voor jezelf', async () => {
    await push(A, [row('k1', 1)]);
    await expect(as(A, 'select * from user_rows')).rejects.toThrow(/permission denied/);
    await expect(as(A, `insert into user_rows (tbl, id, data, updated_at) values ('cheeses', 'x', '{}', 1)`)).rejects.toThrow(/permission denied/);
  });

  it('alleen bekende tabellen, nette ids en geen reuzenrijen', async () => {
    await expect(push(A, [row('k1', 1, {}, 'settings')])).rejects.toThrow(/user_rows_tbl_check/);
    await expect(push(A, [row('../x', 1)])).rejects.toThrow(/user_rows_id_check/);
    await expect(push(A, [row('k1', 1, { notes: 'x'.repeat(25000) })])).rejects.toThrow(/user_rows_data_check/);
    await expect(push(A, Array.from({ length: 501 }, (_, i) => row(`k${i}`, 1)))).rejects.toThrow('Hooguit 500 rijen per keer.');
  });

  it('account verwijderen wist ook je bewaarde kaasplank', async () => {
    await push(A, [row('k1', 1)]);
    await push(B, [row('k1', 1)]);
    await as(A, 'select public.delete_my_account()');
    expect((await pg.query<{ user_id: string }>('select user_id from user_rows')).rows.map((r) => r.user_id)).toEqual([B]);
  });
});

describe("foto's", () => {
  const upload = (user: string, name: string) => as(user, `insert into storage.objects (bucket_id, name) values ('fotos', $1)`, [name]);

  it('een privé-bucket', async () => {
    expect((await pg.query('select public from storage.buckets where id = $1', ['fotos'])).rows).toEqual([{ public: false }]);
  });

  it('alleen in je eigen map, en alleen jij ziet ze', async () => {
    await upload(A, `${A}/f1.jpg`);
    await expect(upload(A, `${B}/f1.jpg`)).rejects.toThrow(/row-level security/);
    await expect(upload(ANON, `${ANON}/f1.jpg`)).rejects.toThrow(/row-level security/);
    expect(await as(A, `select name from storage.objects`)).toEqual([{ name: `${A}/f1.jpg` }]);
    expect(await as(B, `select name from storage.objects`)).toEqual([]);
    expect(await as(B, `delete from storage.objects returning name`)).toEqual([]);
    expect(await as(A, `delete from storage.objects returning name`)).toEqual([{ name: `${A}/f1.jpg` }]);
  });
});
