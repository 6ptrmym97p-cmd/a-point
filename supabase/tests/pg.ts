/**
 * Een echte Postgres (PGlite) met de rollen, het token en alle migraties zoals in Supabase, voor de tests van
 * recensies, volgen, moderatie en de kaasplank in je account. Zie gedeelde-catalogus.test.ts voor de opzet.
 */
import { PGlite, type Transaction } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';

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
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

  -- Supabase Storage, zover de app het gebruikt: buckets, objecten met RLS en storage.foldername().
  create schema storage;
  create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text not null, owner uuid default auth.uid());
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
`;

export const A = '00000000-0000-4000-8000-00000000000a';
export const B = '00000000-0000-4000-8000-00000000000b';
export const C = '00000000-0000-4000-8000-00000000000c';
export const ANON = '00000000-0000-4000-8000-0000000000cc';
export const ADMIN = '00000000-0000-4000-8000-0000000000ad';

export let pg: PGlite;

/** Een verse database met gebruikers A, B, C, een anoniem account en een beheerder. */
export async function freshDatabase(): Promise<void> {
  pg = new PGlite();
  await pg.exec(SUPABASE);
  for (const m of MIGRATIONS) await pg.exec(m);
  await pg.exec(`
    insert into auth.users values ('${A}', 'a@example.org'), ('${B}', 'b@example.org'), ('${C}', 'c@example.org'),
      ('${ANON}', null), ('${ADMIN}', 'beheer@example.org');
    insert into public.admins values ('${ADMIN}');
  `);
}

/** Voert SQL uit zoals de API dat doet: als anon, als ingelogde gebruiker of als anoniem account. */
export async function as<T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  return pg.transaction(async (tx: Transaction) => {
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    if (user) {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user]);
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: user, is_anonymous: user === ANON })]);
    }
    return (await tx.query<T>(sql, params)).rows;
  });
}

export const profile = (user: string, name: string) => as(user, `insert into profiles (name) values ($1) returning user_id, name`, [name]);

/** Zoals de app deelt: een upsert op het id van het proefmoment. */
export const share = (user: string, id: string, fields: Record<string, unknown> = {}) => {
  const row = { id, cheese_key: 'comte', cheese_name: 'Comté', rating: 4, tasted_on: '2026-12-01', ...fields };
  const cols = Object.keys(row);
  const values = cols.map((_, i) => `$${i + 1}`);
  const update = cols.map((c) => `${c} = excluded.${c}`).join(', ');
  return as(user, `insert into reviews (${cols.join(', ')}) values (${values.join(', ')}) on conflict (id) do update set ${update}`, Object.values(row));
};
