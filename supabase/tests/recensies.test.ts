/**
 * Recensies: profielen, delen, lezen en melden, in een echte Postgres (PGlite) met de rollen en het token zoals
 * Supabase ze heeft. Zie gedeelde-catalogus.test.ts voor de opzet.
 */
import { PGlite, type Transaction } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';

const DIR = new URL('../migrations/', import.meta.url);
const MIGRATIONS = readdirSync(DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(new URL(f, DIR), 'utf8'));

const SUPABASE = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const ANON = '00000000-0000-4000-8000-0000000000cc';
const ADMIN = '00000000-0000-4000-8000-0000000000ad';
const T1 = '11111111-1111-4111-8111-111111111111';
const T2 = '22222222-2222-4222-8222-222222222222';
const T3 = '33333333-3333-4333-8333-333333333333';

let pg: PGlite;

beforeEach(async () => {
  pg = new PGlite();
  await pg.exec(SUPABASE);
  for (const m of MIGRATIONS) await pg.exec(m);
  await pg.exec(`
    insert into auth.users values ('${A}', 'a@example.org'), ('${B}', 'b@example.org'), ('${ANON}', null), ('${ADMIN}', 'beheer@example.org');
    insert into public.admins values ('${ADMIN}');
  `);
});

/** Voert SQL uit zoals de API dat doet: als anon, als ingelogde gebruiker of als anoniem account. */
async function as<T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  return pg.transaction(async (tx: Transaction) => {
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    if (user) {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user]);
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: user, is_anonymous: user === ANON })]);
    }
    return (await tx.query<T>(sql, params)).rows;
  });
}

const profile = (user: string, name: string) => as(user, `insert into profiles (name) values ($1) returning user_id, name`, [name]);

/** Zoals de app deelt: een upsert op het id van het proefmoment. */
const share = (user: string, id: string, fields: Record<string, unknown> = {}) => {
  const row = { id, cheese_key: 'comte', cheese_name: 'Comté', rating: 4, tasted_on: '2026-12-01', ...fields };
  const cols = Object.keys(row);
  const values = cols.map((_, i) => `$${i + 1}`);
  const update = cols.map((c) => `${c} = excluded.${c}`).join(', ');
  return as(user, `insert into reviews (${cols.join(', ')}) values (${values.join(', ')}) on conflict (id) do update set ${update}`, Object.values(row));
};

const cheese = async (key = 'comte', user: string | null = null) =>
  (await as<{ r: { count: number; average: number | null; distribution: number[]; reviews: Record<string, unknown>[] } }>(user, `select cheese_reviews($1) as r`, [key]))[0].r;

describe('profielen', () => {
  it('een ingelogde gebruiker kiest een naam; die is voor iedereen te zien, het e-mailadres niet', async () => {
    const [p] = await profile(A, 'Kaasliefhebber');
    expect(p).toEqual({ user_id: A, name: 'Kaasliefhebber' });
    expect(await as(null, `select user_id, name from profiles`)).toEqual([{ user_id: A, name: 'Kaasliefhebber' }]);
    await expect(as(null, `select email from auth.users`)).rejects.toThrow(/permission denied/);
  });

  it('elke naam één keer, ongeacht hoofdletters', async () => {
    await profile(A, 'Kaasliefhebber');
    await expect(profile(B, 'kaasLIEFHEBBER')).rejects.toThrow(/duplicate key|unique/);
  });

  it('geen e-mailadres, link of beheernaam als naam, en niet te kort of te lang', async () => {
    for (const bad of ['a', 'iemand@example.org', 'www.site.nl/x', 'Beheer', ' Piet', 'Piet  Jan', 'x'.repeat(31), '<b>Piet</b>'])
      await expect(profile(A, bad), bad).rejects.toThrow(/profile_name|violates check/);
    await expect(profile(A, 'Brie-liefhebber 77')).resolves.toHaveLength(1);
  });

  it('een anoniem account (voor voorstellen) en een bezoeker zonder inlog maken geen profiel', async () => {
    await expect(profile(ANON, 'Anoniempje')).rejects.toThrow(/row-level security/);
    await expect(as(null, `insert into profiles (name) values ('Niemand')`)).rejects.toThrow(/permission denied/);
  });

  it('je wijzigt alleen je eigen naam, en niet van wie het profiel is', async () => {
    await profile(A, 'Eerst');
    await profile(B, 'Ander');
    await as(A, `update profiles set name = 'Daarna' where user_id = $1`, [A]);
    expect(await as(B, `update profiles set name = 'Gekaapt' where user_id = $1 returning name`, [A])).toEqual([]);
    await expect(as(A, `update profiles set user_id = $1`, [B])).rejects.toThrow(/permission denied/);
    expect(await as(null, `select name from profiles order by name`)).toEqual([{ name: 'Ander' }, { name: 'Daarna' }]);
  });
});

describe('recensies delen', () => {
  beforeEach(async () => {
    await profile(A, 'Annemarie');
    await profile(B, 'Bas');
  });

  it('delen zoals de app: upsert op het id van het proefmoment; nogmaals delen werkt hem bij', async () => {
    await share(A, T1, { notes: 'Nootachtig', drink: 'Vin jaune', tags: ['nootachtig', 'karamel'], pairing: ['witte wijn'], age_days: 540, age_exact: false });
    await share(A, T1, { rating: 4.5, notes: 'Nog beter dan gedacht', drink: 'Vin jaune' });
    const rows = await as<{ user_id: string; rating: string; notes: string }>(null, `select user_id, rating, notes from reviews`);
    expect(rows).toEqual([{ user_id: A, rating: '4.5', notes: 'Nog beter dan gedacht' }]);
  });

  it('niemand deelt namens een ander of overschrijft andermans recensie', async () => {
    await share(A, T1);
    await expect(share(B, T1, { notes: 'Gekaapt' })).rejects.toThrow(/row-level security/);
    await expect(as(B, `insert into reviews (id, user_id, cheese_key, cheese_name, rating, tasted_on) values ($1, $2, 'comte', 'Comté', 1, '2026-12-01')`, [T2, A])).rejects.toThrow(/permission denied/);
    expect(await as(B, `update reviews set notes = 'Gekaapt' where id = $1 returning id`, [T1])).toEqual([]);
    expect(await as(B, `delete from reviews where id = $1 returning id`, [T1])).toEqual([]);
    expect(await as(null, `select notes from reviews`)).toEqual([{ notes: null }]);
  });

  it('zonder profiel, anoniem of zonder inlog deel je niets', async () => {
    await expect(share(ANON, T1)).rejects.toThrow(/Log in met Google/);
    await expect(as(null, `insert into reviews (id, cheese_key, cheese_name, rating, tasted_on) values ($1, 'comte', 'Comté', 4, '2026-12-01')`, [T1])).rejects.toThrow(/permission denied/);
    await pg.exec(`insert into auth.users values ('00000000-0000-4000-8000-0000000000ee', 'nieuw@example.org')`);
    await expect(share('00000000-0000-4000-8000-0000000000ee', T1)).rejects.toThrow(/foreign key/);
  });

  it('alleen geldige waarden: halve sterren, geen datum in de toekomst, korte smaaknoten', async () => {
    await expect(share(A, T1, { rating: 4.3 })).rejects.toThrow(/check/);
    await expect(share(A, T1, { rating: 0 })).rejects.toThrow(/check/);
    await expect(share(A, T1, { tasted_on: '2999-01-01' })).rejects.toThrow(/toekomst/);
    await expect(share(A, T1, { tags: ['x'.repeat(41)] })).rejects.toThrow(/check/);
    await expect(share(A, T1, { cheese_key: 'Comté!' })).rejects.toThrow(/check/);
    await expect(share(A, T1, { profile: JSON.stringify({ intensity: 9 }) })).rejects.toThrow(/check/);
    await expect(share(A, T1, { notes: 'x'.repeat(2001) })).rejects.toThrow(/check/);
    await expect(share(A, T1, { rating: 0.5, profile: JSON.stringify({ intensity: 4.5, salt: 1 }) })).resolves.toEqual([]);
  });

  it('wie deelt kan niet zelf "verborgen" uitzetten of een ander id kiezen', async () => {
    await share(A, T1);
    await as(ADMIN, `update reviews set hidden = true where id = $1`, [T1]);
    await as(A, `update reviews set hidden = false, id = $2 where id = $1`, [T1, T2]);
    const [row] = (await pg.query<{ id: string; hidden: boolean }>(`select id, hidden from reviews`)).rows;
    expect(row).toEqual({ id: T1, hidden: true });
  });

  it('hooguit 100 nieuwe recensies per dag', async () => {
    await as(A, `
      insert into reviews (id, cheese_key, cheese_name, rating, tasted_on)
      select gen_random_uuid(), 'kaas-' || i, 'Kaas ' || i, 3, '2026-12-01' from generate_series(1, 100) as i
    `);
    await expect(share(A, T1)).rejects.toThrow(/morgen weer/);
  });
});

describe('recensies lezen', () => {
  beforeEach(async () => {
    await profile(A, 'Annemarie');
    await profile(B, 'Bas');
    await share(A, T1, { rating: 4.5, notes: 'Heerlijk', drink: 'Vin jaune', tasted_on: '2026-12-01' });
    await share(A, T2, { cheese_key: 'beaufort', cheese_name: 'Beaufort', rating: 3, tasted_on: '2026-11-20' });
    await share(B, T3, { rating: 0.5, tasted_on: '2026-12-05' });
  });

  it('de kaaspagina: aantal, gemiddelde, verdeling en recensies met naam en aantal van de proever, nieuwste eerst', async () => {
    const r = await cheese('comte');
    expect(r.count).toBe(2);
    expect(r.average).toBe(2.5);
    expect(r.distribution).toEqual([1, 0, 0, 1, 0]);
    expect(r.reviews.map((x) => [x.author, x.authorCount, x.rating])).toEqual([
      ['Bas', 1, 0.5],
      ['Annemarie', 2, 4.5],
    ]);
    expect(r.reviews[1]).toMatchObject({ id: T1, userId: A, cheeseKey: 'comte', cheeseName: 'Comté', tastedOn: '2026-12-01', notes: 'Heerlijk', drink: 'Vin jaune', tags: [], pairing: [] });
    expect(r.reviews[1]).not.toHaveProperty('hidden');
  });

  it('een kaas zonder recensies', async () => {
    expect(await cheese('brie-de-meaux')).toEqual({ count: 0, average: null, distribution: [0, 0, 0, 0, 0], reviews: [] });
  });

  it('een proever: naam, aantal en wat die proefde', async () => {
    const [{ r }] = await as<{ r: { name: string; count: number; reviews: { cheeseName: string; drink?: string }[] } }>(null, `select reviewer($1) as r`, [A]);
    expect(r).toMatchObject({ userId: A, name: 'Annemarie', count: 2 });
    expect(r.reviews.map((x) => [x.cheeseName, x.drink])).toEqual([
      ['Comté', 'Vin jaune'],
      ['Beaufort', undefined],
    ]);
    expect((await as<{ r: unknown }>(null, `select reviewer($1) as r`, [ADMIN]))[0].r).toBeNull();
  });

  it('een verborgen recensie telt nergens meer mee, behalve voor de schrijver zelf', async () => {
    await as(ADMIN, `update reviews set hidden = true where id = $1`, [T3]);
    const r = await cheese('comte');
    expect(r.count).toBe(1);
    expect(r.reviews.map((x) => x.id)).toEqual([T1]);
    expect(await as(null, `select id from reviews where id = $1`, [T3])).toEqual([]);
    expect(await as(B, `select id, hidden from reviews where id = $1`, [T3])).toEqual([{ id: T3, hidden: true }]);
    expect(await as(A, `select id from reviews where id = $1`, [T3])).toEqual([]);
  });

  it('intrekken: weg voor iedereen', async () => {
    await as(A, `delete from reviews where id = $1`, [T1]);
    expect((await cheese('comte')).reviews.map((x) => x.author)).toEqual(['Bas']);
  });
});

describe('melden en beheer', () => {
  beforeEach(async () => {
    await profile(A, 'Annemarie');
    await profile(B, 'Bas');
    await share(A, T1, { notes: 'Koop dit bij mijn webwinkel' });
  });

  it('melden kan één keer per recensie; alleen beheerders zien meldingen', async () => {
    await as(B, `insert into review_reports (review_id, reason) values ($1, 'reclame')`, [T1]);
    await expect(as(B, `insert into review_reports (review_id) values ($1)`, [T1])).rejects.toThrow(/duplicate key/);
    expect(await as(B, `select review_id from review_reports`)).toEqual([]);
    expect((await as<{ r: unknown[] }>(B, `select reported_reviews() as r`))[0].r).toEqual([]);
    const [{ r }] = await as<{ r: Record<string, unknown>[] }>(ADMIN, `select reported_reviews() as r`);
    expect(r).toEqual([expect.objectContaining({ id: T1, author: 'Annemarie', notes: 'Koop dit bij mijn webwinkel', reports: 1, reasons: ['reclame'] })]);
  });

  it('zonder account (of anoniem) meld je niets', async () => {
    await expect(as(null, `insert into review_reports (review_id) values ($1)`, [T1])).rejects.toThrow(/permission denied/);
    await expect(as(ANON, `insert into review_reports (review_id) values ($1)`, [T1])).rejects.toThrow(/row-level security/);
  });

  it('beheer verbergt: de recensie en de melding verdwijnen uit de lijsten', async () => {
    await as(B, `insert into review_reports (review_id) values ($1)`, [T1]);
    expect(await as(B, `update reviews set hidden = true where id = $1 returning id`, [T1])).toEqual([]);
    await as(ADMIN, `update reviews set hidden = true where id = $1`, [T1]);
    expect((await as<{ r: unknown[] }>(ADMIN, `select reported_reviews() as r`))[0].r).toEqual([]);
    expect((await cheese('comte')).count).toBe(0);
  });

  it('beheer handelt een melding af zonder te verbergen', async () => {
    await as(B, `insert into review_reports (review_id) values ($1)`, [T1]);
    await as(B, `delete from review_reports where review_id = $1`, [T1]);
    expect((await pg.query(`select review_id from review_reports`)).rows).toHaveLength(1);
    await as(ADMIN, `delete from review_reports where review_id = $1`, [T1]);
    expect((await as<{ r: unknown[] }>(ADMIN, `select reported_reviews() as r`))[0].r).toEqual([]);
    expect((await cheese('comte')).count).toBe(1);
  });
});

describe('account verwijderen', () => {
  it('profiel, recensies, meldingen en de inlog zelf verdwijnen; voorstellen aan de catalogus blijven zonder naam', async () => {
    await profile(A, 'Annemarie');
    await profile(B, 'Bas');
    await share(A, T1);
    await share(B, T2);
    await as(A, `insert into review_reports (review_id) values ($1)`, [T2]);
    await as(A, `insert into contributions (kind, data) values ('cheese', '{"name":"Nieuwe kaas"}')`);
    expect(await as(A, `select delete_my_account() as r`)).toEqual([{ r: 'alles' }]);
    expect((await pg.query(`select id from auth.users where id = $1`, [A])).rows).toEqual([]);
    expect((await pg.query(`select * from profiles where user_id = $1`, [A])).rows).toEqual([]);
    expect((await pg.query<{ id: string }>(`select id from reviews`)).rows).toEqual([{ id: T2 }]);
    expect((await pg.query(`select * from review_reports`)).rows).toEqual([]);
    expect((await pg.query(`select created_by from contributions`)).rows).toEqual([{ created_by: null }]);
  });

  it('zonder inlog kan het niet', async () => {
    await expect(as(null, `select delete_my_account()`)).rejects.toThrow(/permission denied/);
  });
});
