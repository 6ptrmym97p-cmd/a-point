-- Je kaasplank in je account: kazen, proefnotities, aankopen, kaasboeren, verlanglijst, eigen catalogus en
-- foto's, zodat je ze op al je apparaten hebt en niets kwijtraakt als een toestel stukgaat.
--
-- Privé: alleen jij leest en schrijft je eigen rijen, en alleen via sync_push en sync_pull (geen directe toegang
-- tot de tabel). Foto's staan in de privé-bucket 'fotos', in een map met je eigen gebruikers-id.
-- De app werkt eerst op het toestel en synchroniseert op de achtergrond; per rij wint de nieuwste versie
-- (updatedAt). Verwijderen is een rij met deleted = true, zodat andere apparaten het ook verwijderen.
--
-- Draai dit na 20261209000000_recensies.sql (voor is_member en delete_my_account). Veilig om opnieuw te draaien.

create sequence if not exists public.user_rows_rev;

create table if not exists public.user_rows (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tbl text not null check (tbl in ('cheeses', 'purchases', 'tastings', 'shops', 'wishlist', 'userCatalog', 'photos')),
  id text not null check (id ~ '^[A-Za-z0-9_:.-]{1,64}$'),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 20000),
  updated_at bigint not null,
  deleted boolean not null default false,
  -- Volgorde van wijzigen over alle gebruikers heen; een apparaat haalt op wat na zijn laatste rev kwam.
  rev bigint not null default nextval('public.user_rows_rev'),
  primary key (user_id, tbl, id)
);
create index if not exists user_rows_by_rev on public.user_rows (user_id, rev);

alter table public.user_rows enable row level security;
-- Geen beleid en geen rechten: alleen de functies hieronder komen erbij.
revoke all on table public.user_rows from anon, authenticated;
revoke all on sequence public.user_rows_rev from anon, authenticated;

-- Wijzigingen van dit apparaat opslaan. Per rij wint de nieuwste versie; een oudere wordt genegeerd en komt bij
-- de volgende sync_pull terug. Geeft het aantal rijen dat is opgeslagen.
create or replace function public.sync_push(p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  n integer;
begin
  if not public.is_member() then
    raise exception 'Log eerst in met Google.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'Hooguit 500 rijen per keer.' using errcode = '22023';
  end if;
  -- Eén sync tegelijk per gebruiker: zo mist sync_pull nooit een wijziging die nog bezig was.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  if (select count(*) from public.user_rows where user_id = uid) + jsonb_array_length(p_rows) > 50000 then
    raise exception 'Je kaasplank is te groot om te bewaren.' using errcode = '54000';
  end if;

  with incoming as (
    select distinct on (r ->> 'tbl', r ->> 'id')
           r ->> 'tbl' as tbl, r ->> 'id' as id, coalesce(r -> 'data', '{}'::jsonb) as data,
           (r ->> 'updatedAt')::bigint as updated_at, coalesce((r ->> 'deleted')::boolean, false) as deleted
    from jsonb_array_elements(p_rows) as r
    order by r ->> 'tbl', r ->> 'id', (r ->> 'updatedAt')::bigint desc
  ),
  saved as (
    insert into public.user_rows as u (user_id, tbl, id, data, updated_at, deleted)
    select uid, tbl, id, case when deleted then '{}'::jsonb else data end, updated_at, deleted from incoming
    on conflict (user_id, tbl, id) do update
      set data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted, rev = nextval('public.user_rows_rev')
      where excluded.updated_at > u.updated_at
    returning 1
  )
  select count(*) into n from saved;
  return n;
end;
$$;
revoke all on function public.sync_push(jsonb) from public, anon;
grant execute on function public.sync_push(jsonb) to authenticated;

-- Wat er na rev p_since veranderde, oudste eerst, hooguit p_limit rijen. `last` is de rev om de volgende keer
-- vanaf te vragen; `more` zegt of er nog meer klaarstaat.
create or replace function public.sync_pull(p_since bigint default 0, p_limit integer default 500)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  lim integer := least(greatest(coalesce(p_limit, 500), 1), 1000);
  result jsonb;
begin
  if not public.is_member() then
    raise exception 'Log eerst in met Google.' using errcode = '42501';
  end if;
  -- Wacht op een sync_push van jezelf die nog bezig is (zie daar).
  perform pg_advisory_xact_lock_shared(hashtextextended(uid::text, 0));
  with page as (
    select tbl, id, data, updated_at, deleted, rev
    from public.user_rows
    where user_id = uid and rev > coalesce(p_since, 0)
    order by rev
    limit lim + 1
  ),
  shown as (
    select * from page order by rev limit lim
  )
  select jsonb_build_object(
    'rows', coalesce(jsonb_agg(jsonb_build_object('tbl', tbl, 'id', id, 'data', data, 'updatedAt', updated_at, 'deleted', deleted) order by rev), '[]'::jsonb),
    'last', coalesce(max(rev), coalesce(p_since, 0)),
    'more', (select count(*) from page) > lim
  )
  into result
  from shown;
  return result;
end;
$$;
revoke all on function public.sync_pull(bigint, integer) from public, anon;
grant execute on function public.sync_pull(bigint, integer) to authenticated;

-- Foto's: een privé-bucket, per gebruiker een map met het eigen id (fotos/<user id>/<foto id>).
-- Alleen als Supabase Storage er is (in de tests staat een nagebootste versie).
do $$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'Geen Supabase Storage: foto''s worden niet in je account bewaard.';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('fotos', 'fotos', false, 5242880, array['image/jpeg', 'image/webp', 'image/png'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

  execute 'drop policy if exists "eigen fotos lezen" on storage.objects';
  execute $p$create policy "eigen fotos lezen" on storage.objects for select to authenticated
    using (bucket_id = 'fotos' and public.is_member() and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  execute 'drop policy if exists "eigen fotos bewaren" on storage.objects';
  execute $p$create policy "eigen fotos bewaren" on storage.objects for insert to authenticated
    with check (bucket_id = 'fotos' and public.is_member() and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  execute 'drop policy if exists "eigen fotos vervangen" on storage.objects';
  execute $p$create policy "eigen fotos vervangen" on storage.objects for update to authenticated
    using (bucket_id = 'fotos' and public.is_member() and (storage.foldername(name))[1] = auth.uid()::text)
    with check (bucket_id = 'fotos' and public.is_member() and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  execute 'drop policy if exists "eigen fotos verwijderen" on storage.objects';
  execute $p$create policy "eigen fotos verwijderen" on storage.objects for delete to authenticated
    using (bucket_id = 'fotos' and public.is_member() and (storage.foldername(name))[1] = auth.uid()::text)$p$;
end
$$;

-- Account verwijderen: nu ook je bewaarde kaasplank. (Je foto's verwijdert de app eerst via Storage.)
create or replace function public.delete_my_account()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Niet ingelogd' using errcode = '42501';
  end if;
  delete from public.user_rows where user_id = uid;
  delete from public.profiles where user_id = uid;
  delete from public.review_reports where reporter = uid;
  begin
    delete from auth.users where id = uid;
  exception when insufficient_privilege then
    return 'profiel';
  end;
  return 'alles';
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
