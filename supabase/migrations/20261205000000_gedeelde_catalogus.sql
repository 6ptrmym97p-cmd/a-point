-- Gedeelde catalogus van à point: aanvullingen van gebruikers op kazen en makers.
--
-- Eén tabel met voorstellen. Iedereen met de app mag voorstellen doen (anoniem ingelogd, zonder e-mail);
-- alleen beheerders (tabel admins) keuren goed of af. Goedgekeurde voorstellen leest iedereen, ook zonder inlog.
-- De app voegt ze samen met de ingebouwde catalogus: een voorstel zonder target is een nieuwe kaas of maker
-- (id 'c:<uuid>'), een voorstel met target vult een bestaande aan (alleen de genoemde velden; null wist een veld).
--
-- Draai dit één keer in de SQL-editor van Supabase (of met `supabase db push`). Zie README, "Gedeelde catalogus".

-- Wie mag nakijken. Alleen via de SQL-editor te vullen: niet leesbaar of schrijfbaar via de API.
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;
revoke all on table public.admins from anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Wat een voorstel mag bevatten: dezelfde velden en waarden als de catalogus in de app (src/db/types.ts).
create or replace function public.contribution_ok(p_kind text, p_target text, p_data jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_data) = 'object'
    and p_data <> '{}'::jsonb
    and octet_length(p_data::text) <= 2000
    and not exists (
      select 1
      from jsonb_each(p_data) as f(k, v)
      where not (
          case p_kind
            when 'maker' then k in ('name', 'kind', 'place', 'region', 'country', 'web')
            when 'cheese' then k in ('name', 'country', 'region', 'milkAnimal', 'style', 'pdo', 'isGouda', 'raw', 'makerId', 'soort')
            else false
          end
        )
        -- Een veld wissen (null) kan alleen bij een aanvulling op iets bestaands, en nooit de naam.
        or (jsonb_typeof(v) = 'null' and (p_target is null or k = 'name'))
        or (jsonb_typeof(v) <> 'null' and k in ('pdo', 'isGouda', 'raw') and jsonb_typeof(v) <> 'boolean')
        or (jsonb_typeof(v) <> 'null' and k not in ('pdo', 'isGouda', 'raw')
            and (jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') not between 1 and 120))
    )
    and (p_target is not null or char_length(coalesce(p_data ->> 'name', '')) between 2 and 80)
    and (p_data ->> 'name' is null or char_length(p_data ->> 'name') between 2 and 80)
    and (p_data ->> 'kind' is null or p_data ->> 'kind' in ('boerderij', 'kaasmakerij', 'affineur', 'zuivelbedrijf'))
    and (p_data ->> 'milkAnimal' is null or p_data ->> 'milkAnimal' in ('koe', 'geit', 'schaap', 'buffel', 'gemengd'))
    and (p_data ->> 'style' is null or p_data ->> 'style' in ('hard', 'halfhard', 'witte-korst', 'gewassen-korst', 'blauw', 'vers'))
    and (p_data ->> 'web' is null or p_data ->> 'web' ~ '^https?://[^[:space:]]+$')
    and (p_data ->> 'makerId' is null or p_data ->> 'makerId' ~ '^[a-z0-9][a-z0-9:._-]{0,119}$')
    and (p_data ->> 'soort' is null or p_data ->> 'soort' ~ '^[a-z0-9][a-z0-9:._-]{0,119}$');
$$;

create table if not exists public.contributions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('maker', 'cheese')),
  -- Leeg: iets nieuws. Anders het id van de kaas of maker die wordt aangevuld (ingebouwd of 'c:<uuid>').
  target text check (target ~ '^[a-z0-9][a-z0-9:._-]{0,119}$'),
  data jsonb not null,
  -- Toelichting voor wie nakijkt, bv. de website van de maker als bron.
  note text check (char_length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text check (char_length(review_note) <= 500),
  -- Blijft staan als een anoniem account wordt opgeruimd: goedgekeurde aanvullingen horen bij iedereen.
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint contribution_valid check (public.contribution_ok(kind, target, data))
);
create index if not exists contributions_status on public.contributions (status, updated_at);
create index if not exists contributions_author on public.contributions (created_by, created_at);

-- Bij een nieuw voorstel: altijd van wie inlogde en altijd eerst nakijken; hooguit 50 per dag per account.
create or replace function public.contributions_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Log in om iets voor te stellen' using errcode = '42501';
  end if;
  if (select count(*) from public.contributions
      where created_by = auth.uid() and created_at > now() - interval '1 day') >= 50 then
    raise exception 'Te veel voorstellen vandaag; probeer het morgen weer' using errcode = 'P0001';
  end if;
  new.created_by := auth.uid();
  new.status := 'pending';
  new.review_note := null;
  new.reviewed_at := null;
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists contributions_before_insert on public.contributions;
create trigger contributions_before_insert
  before insert on public.contributions
  for each row execute function public.contributions_before_insert();

create or replace function public.contributions_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if new.status is distinct from old.status then
    new.reviewed_at := case when new.status = 'pending' then null else now() end;
  end if;
  return new;
end;
$$;
drop trigger if exists contributions_before_update on public.contributions;
create trigger contributions_before_update
  before update on public.contributions
  for each row execute function public.contributions_before_update();

-- Rechten per kolom: wie voorstelt kiest alleen soort, doel, inhoud en toelichting.
-- created_by is voor niemand via de API te lezen; de toelichting alleen voor beheerders (contributions_for_review).
alter table public.contributions enable row level security;
revoke all on table public.contributions from anon, authenticated;
grant select (id, kind, target, data, status, review_note, created_at, reviewed_at, updated_at)
  on table public.contributions to anon, authenticated;
-- Het id kiest de app zelf, zodat insturen geen RETURNING (en dus geen leesrecht op alle kolommen) nodig heeft.
grant insert (id, kind, target, data, note) on table public.contributions to authenticated;
grant update (status, review_note, data) on table public.contributions to authenticated;
grant delete on table public.contributions to authenticated;

drop policy if exists "goedgekeurd is openbaar" on public.contributions;
create policy "goedgekeurd is openbaar" on public.contributions
  for select to anon, authenticated
  using (status = 'approved');

drop policy if exists "eigen voorstellen lezen" on public.contributions;
create policy "eigen voorstellen lezen" on public.contributions
  for select to authenticated
  using (created_by = auth.uid());

drop policy if exists "beheerders lezen alles" on public.contributions;
create policy "beheerders lezen alles" on public.contributions
  for select to authenticated
  using (public.is_admin());

drop policy if exists "voorstellen doen" on public.contributions;
create policy "voorstellen doen" on public.contributions
  for insert to authenticated
  with check (created_by = auth.uid() and status = 'pending');

drop policy if exists "beheerders keuren" on public.contributions;
create policy "beheerders keuren" on public.contributions
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "eigen voorstel intrekken" on public.contributions;
create policy "eigen voorstel intrekken" on public.contributions
  for delete to authenticated
  using ((created_by = auth.uid() and status = 'pending') or public.is_admin());

-- Voor beheerders: voorstellen mét toelichting. Wachtend (oudste eerst) of al nagekeken (nieuwste eerst).
create or replace function public.contributions_for_review(p_pending boolean)
returns table (
  id uuid, kind text, target text, data jsonb, note text, status text, review_note text,
  created_at timestamptz, reviewed_at timestamptz, updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.kind, c.target, c.data, c.note, c.status, c.review_note, c.created_at, c.reviewed_at, c.updated_at
  from public.contributions c
  where public.is_admin()
    and (case when p_pending then c.status = 'pending' else c.status <> 'pending' end)
  order by case when p_pending then c.created_at end asc, c.reviewed_at desc nulls last
  limit case when p_pending then 200 else 40 end;
$$;
revoke all on function public.contributions_for_review(boolean) from public, anon;
grant execute on function public.contributions_for_review(boolean) to authenticated;
