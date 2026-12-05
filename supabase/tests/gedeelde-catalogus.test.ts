/**
 * Test van het databaseschema en de toegangsregels, in een echte Postgres (PGlite, in het geheugen).
 * Supabase zelf bootsen we na zoals het is: de rollen anon en authenticated, auth.uid() uit het token
 * en de standaardrechten waarmee Supabase elke nieuwe tabel voor iedereen openzet.
 */
import { PGlite, type Transaction } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';

const MIGRATION = readFileSync(new URL('../migrations/20261205000000_gedeelde_catalogus.sql', import.meta.url), 'utf8');

const SUPABASE = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const ADMIN = '00000000-0000-4000-8000-0000000000ad';

let pg: PGlite;

beforeEach(async () => {
  pg = new PGlite();
  await pg.exec(SUPABASE);
  await pg.exec(MIGRATION);
  await pg.exec(`
    insert into auth.users values ('${A}', 'a@example.org'), ('${B}', 'b@example.org'), ('${ADMIN}', 'beheer@example.org');
    insert into public.admins values ('${ADMIN}');
  `);
});

/** Voert SQL uit zoals de API dat doet: als anon (geen gebruiker) of als ingelogde gebruiker. */
async function as<T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  return pg.transaction(async (tx: Transaction) => {
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    if (user) await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user]);
    return (await tx.query<T>(sql, params)).rows;
  });
}

const propose = (user: string | null, data: object, kind = 'cheese', target: string | null = null) =>
  as<{ id: string; status: string }>(user, `insert into contributions (kind, target, data) values ($1, $2, $3) returning id, status`, [
    kind,
    target,
    JSON.stringify(data),
  ]);

const approve = (id: string, user = ADMIN) => as(user, `update contributions set status = 'approved' where id = $1 returning id`, [id]);

describe('voorstellen doen', () => {
  it('een ingelogde gebruiker stelt een nieuwe kaas voor; die wacht op nakijken', async () => {
    const [row] = await propose(A, { name: 'Boeren-Leidse', milkAnimal: 'koe', style: 'halfhard', makerId: 'captein' });
    expect(row.status).toBe('pending');
    const [stored] = (await pg.query<{ created_by: string }>(`select created_by from contributions where id = $1`, [row.id])).rows;
    expect(stored.created_by).toBe(A);
  });

  it('zoals de app het doet: eigen id, zonder iets terug te lezen', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    await as(A, `insert into contributions (id, kind, data, note) values ($1, 'cheese', '{"name":"Eigen id"}', 'bron')`, [id]);
    const [stored] = (await pg.query<{ status: string; created_by: string }>(`select status, created_by from contributions where id = $1`, [id])).rows;
    expect(stored).toEqual({ status: 'pending', created_by: A });
  });

  it('zonder inlog kan niemand iets voorstellen', async () => {
    await expect(propose(null, { name: 'Spam' })).rejects.toThrow(/permission denied/);
  });

  it('wie voorstelt kan niet zelf goedkeuren of een ander als auteur opgeven', async () => {
    await expect(
      as(A, `insert into contributions (kind, data, status) values ('cheese', '{"name":"Snel"}', 'approved')`),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as(A, `insert into contributions (kind, data, created_by) values ('cheese', '{"name":"Snel"}', '${B}')`),
    ).rejects.toThrow(/permission denied/);
  });

  it('alleen bekende velden en waarden', async () => {
    await expect(propose(A, { name: 'Kaas', prijs: 12 })).rejects.toThrow(/contribution_valid/);
    await expect(propose(A, { name: 'Kaas', milkAnimal: 'kameel' })).rejects.toThrow(/contribution_valid/);
    await expect(propose(A, { name: 'K' })).rejects.toThrow(/contribution_valid/);
    await expect(propose(A, { name: 'Huis', web: 'javascript:alert(1)' }, 'maker')).rejects.toThrow(/contribution_valid/);
    await expect(propose(A, { name: 'Kaas', pdo: 'ja' })).rejects.toThrow(/contribution_valid/);
    await expect(propose(A, { region: 'Texel' })).rejects.toThrow(/contribution_valid/);
    await expect(propose(A, { name: 'x'.repeat(30), region: 'y'.repeat(121) })).rejects.toThrow(/contribution_valid/);
  });

  it('een aanvulling op iets bestaands mag een veld wissen, maar nooit de naam', async () => {
    const [ok] = await propose(A, { region: null, place: 'Zoeterwoude' }, 'maker', 'captein');
    expect(ok.status).toBe('pending');
    await expect(propose(A, { name: null }, 'maker', 'captein')).rejects.toThrow(/contribution_valid/);
    await expect(propose(A, { name: 'Nieuw huis', region: null }, 'maker')).rejects.toThrow(/contribution_valid/);
  });

  it('hooguit 50 voorstellen per dag per account', async () => {
    for (let i = 0; i < 50; i++) await propose(A, { name: `Kaas ${i}` });
    await expect(propose(A, { name: 'Nog een' })).rejects.toThrow(/Te veel voorstellen/);
    await expect(propose(B, { name: 'Van B' })).resolves.toHaveLength(1);
  });
});

describe('lezen', () => {
  it('iedereen leest goedgekeurde voorstellen; wachtende ziet alleen de maker ervan en de beheerder', async () => {
    const [mine] = await propose(A, { name: 'Wachtkaas' });
    const [other] = await propose(A, { name: 'Goede kaas' });
    await approve(other.id);

    const anon = await as<{ id: string }>(null, `select id, data from contributions`);
    expect(anon.map((r) => r.id)).toEqual([other.id]);
    const b = await as<{ id: string }>(B, `select id from contributions`);
    expect(b.map((r) => r.id)).toEqual([other.id]);
    const a = await as<{ id: string }>(A, `select id from contributions order by created_at`);
    expect(a.map((r) => r.id).sort()).toEqual([mine.id, other.id].sort());
    const admin = await as(ADMIN, `select id from contributions where status = 'pending'`);
    expect(admin).toHaveLength(1);
  });

  it('wie iets voorstelde is via de API niet te zien, en de beheerderslijst ook niet', async () => {
    await propose(A, { name: 'Kaas' });
    await expect(as(A, `select created_by from contributions`)).rejects.toThrow(/permission denied/);
    await expect(as(null, `select note from contributions`)).rejects.toThrow(/permission denied/);
    await expect(as(B, `select note from contributions`)).rejects.toThrow(/permission denied/);
    await expect(as(null, `select * from contributions`)).rejects.toThrow(/permission denied/);
    await expect(as(A, `select * from admins`)).rejects.toThrow(/permission denied/);
    expect((await as<{ is_admin: boolean }>(A, `select is_admin()`))[0].is_admin).toBe(false);
    expect((await as<{ is_admin: boolean }>(ADMIN, `select is_admin()`))[0].is_admin).toBe(true);
  });
});

describe('nakijken', () => {
  it('alleen een beheerder ziet de toelichting, via contributions_for_review', async () => {
    await as(A, `insert into contributions (kind, data, note) values ('maker', '{"name":"Hoeve Test"}', 'Zie hun website')`);
    const rows = await as<{ note: string; status: string }>(ADMIN, `select * from contributions_for_review(true)`);
    expect(rows).toEqual([expect.objectContaining({ note: 'Zie hun website', status: 'pending' })]);
    expect(await as(B, `select * from contributions_for_review(true)`)).toHaveLength(0);
    await expect(as(null, `select * from contributions_for_review(true)`)).rejects.toThrow(/permission denied/);
    await approve((rows[0] as unknown as { id: string }).id);
    expect(await as(ADMIN, `select * from contributions_for_review(true)`)).toHaveLength(0);
    expect(await as(ADMIN, `select * from contributions_for_review(false)`)).toHaveLength(1);
  });

  it('alleen een beheerder keurt goed; dan staat de tijd van nakijken erbij', async () => {
    const [row] = await propose(A, { name: 'Kaas' });
    expect(await approve(row.id, A)).toHaveLength(0);
    expect(await approve(row.id, B)).toHaveLength(0);
    expect(await approve(row.id)).toHaveLength(1);
    const [stored] = (await pg.query<{ status: string; reviewed_at: Date | null }>(`select status, reviewed_at from contributions where id = $1`, [row.id])).rows;
    expect(stored.status).toBe('approved');
    expect(stored.reviewed_at).not.toBeNull();
  });

  it('ook een beheerder kan soort, doel of auteur niet veranderen, en de inhoud alleen binnen de regels', async () => {
    const [row] = await propose(A, { name: 'Kaas' });
    await expect(as(ADMIN, `update contributions set kind = 'maker' where id = $1`, [row.id])).rejects.toThrow(/permission denied/);
    await expect(as(ADMIN, `update contributions set data = '{"name":"Kaas","foo":1}' where id = $1`, [row.id])).rejects.toThrow(
      /contribution_valid/,
    );
    await expect(as(ADMIN, `update contributions set data = '{"name":"Kaas uit Texel"}' where id = $1 returning id`, [row.id])).resolves.toHaveLength(1);
  });

  it('een eigen voorstel intrekken kan zolang het wacht', async () => {
    const [wait] = await propose(A, { name: 'Wacht' });
    const [done] = await propose(A, { name: 'Klaar' });
    await approve(done.id);
    expect(await as(B, `delete from contributions where id = $1 returning id`, [wait.id])).toHaveLength(0);
    expect(await as(A, `delete from contributions where id = $1 returning id`, [done.id])).toHaveLength(0);
    expect(await as(A, `delete from contributions where id = $1 returning id`, [wait.id])).toHaveLength(1);
  });

  it('een opgeruimd anoniem account laat goedgekeurde aanvullingen staan', async () => {
    const [row] = await propose(A, { name: 'Blijvertje' });
    await approve(row.id);
    await pg.query(`delete from auth.users where id = $1`, [A]);
    expect(await as(null, `select id from contributions`)).toHaveLength(1);
  });
});
