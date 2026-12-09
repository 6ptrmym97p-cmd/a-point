-- Recensies van à point: proefnotities die gebruikers met iedereen delen, zoals bij een wijnapp.
--
-- Wie deelt, logt in met Google en kiest een weergavenaam (profiles). Een recensie hoort bij een kaas uit de
-- catalogus (cheese_key = het catalogus-id, zoals 'comte' of 'c:<uuid>') en heeft hetzelfde id als het
-- proefmoment in de app, zodat bijwerken en intrekken eenvoudig blijven. Iedereen mag recensies lezen, ook zonder
-- inlog. Met wie je at en waar je kocht, komen hier nooit: die velden bestaan niet in deze tabellen.
-- Je e-mailadres staat alleen in auth.users van Supabase en is via de API voor niemand te lezen.
--
-- Draai dit na 20261205000000_gedeelde_catalogus.sql (die maakt admins en is_admin()). Zie README, "Recensies".

-- Een echt account: ingelogd en niet anoniem. Anonieme accounts (voor voorstellen aan de catalogus) delen geen recensies.
create or replace function public.is_member()
returns boolean
language sql
stable
set search_path = ''
as $$
  select auth.uid() is not null and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
$$;
revoke all on function public.is_member() from public;
grant execute on function public.is_member() to anon, authenticated;

-- Een weergavenaam: 2 tot 30 tekens, geen e-mailadres of link, geen namen die op de app of beheer lijken.
create or replace function public.profile_name_ok(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select char_length(p_name) between 2 and 30
    and p_name = btrim(p_name)
    and p_name !~ '\s\s'
    and p_name !~ '[[:cntrl:]@/\\<>]'
    and lower(p_name) not in ('à point', 'a point', 'apoint', 'beheer', 'beheerder', 'admin', 'moderator', 'anoniem', 'jij');
$$;

create table if not exists public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null constraint profile_name check (public.profile_name_ok(name)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Elke naam één keer, hoofdletters tellen niet.
create unique index if not exists profiles_name_key on public.profiles (lower(name));

create or replace function public.profiles_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.created_at := now();
  else
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists profiles_before_write on public.profiles;
create trigger profiles_before_write
  before insert or update on public.profiles
  for each row execute function public.profiles_before_write();

alter table public.profiles enable row level security;
revoke all on table public.profiles from anon, authenticated;
grant select (user_id, name, created_at) on table public.profiles to anon, authenticated;
grant insert (name), update (name) on table public.profiles to authenticated;

drop policy if exists "profielen zijn openbaar" on public.profiles;
create policy "profielen zijn openbaar" on public.profiles
  for select to anon, authenticated
  using (true);

drop policy if exists "eigen profiel maken" on public.profiles;
create policy "eigen profiel maken" on public.profiles
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_member());

drop policy if exists "eigen profiel wijzigen" on public.profiles;
create policy "eigen profiel wijzigen" on public.profiles
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Korte teksten in een lijst (smaaknoten, waarbij): hooguit p_max stuks van 1 tot p_len tekens.
create or replace function public.short_texts(p_list text[], p_max integer, p_len integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(cardinality(p_list), 0) <= p_max
    and not exists (select 1 from unnest(p_list) as x where x is null or char_length(x) not between 1 and p_len);
$$;

-- Het smaakprofiel zoals in de app: vier assen van 1 tot 5.
create or replace function public.taste_profile_ok(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is null or (
    jsonb_typeof(p) = 'object'
    and not exists (
      select 1 from jsonb_each(p) as f(k, v)
      where k not in ('intensity', 'salt', 'maturity', 'body')
        or jsonb_typeof(v) <> 'number'
        or (v #>> '{}')::numeric not between 1 and 5
    )
  );
$$;

create table if not exists public.reviews (
  -- Hetzelfde id als het proefmoment in de app.
  id uuid primary key,
  user_id uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  cheese_key text not null check (cheese_key ~ '^[a-z0-9][a-z0-9:._-]{0,119}$'),
  -- De naam zoals de proever hem kent; voor de lijst van wat iemand proefde.
  cheese_name text not null check (char_length(cheese_name) between 1 and 120),
  rating numeric(2, 1) not null check (rating between 0.5 and 5 and rating * 2 = trunc(rating * 2)),
  tasted_on date not null check (tasted_on >= date '1990-01-01'),
  notes text check (char_length(notes) between 1 and 2000),
  tags text[] not null default '{}' check (public.short_texts(tags, 30, 40)),
  texture text check (char_length(texture) between 1 and 40),
  -- Wat de proever erbij dronk, in eigen woorden.
  drink text check (char_length(drink) between 1 and 120),
  pairing text[] not null default '{}' check (public.short_texts(pairing, 20, 40)),
  profile jsonb check (public.taste_profile_ok(profile)),
  -- Leeftijd van de kaas bij het proeven; exact als die uit de productiedatum komt.
  age_days integer check (age_days between 0 and 20000),
  age_exact boolean,
  -- Door een beheerder verborgen na een melding. Alleen de schrijver ziet hem dan nog.
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reviews_cheese on public.reviews (cheese_key, tasted_on desc);
create index if not exists reviews_author on public.reviews (user_id, created_at desc);

-- Altijd van wie inlogde; hooguit 100 nieuwe per dag; niet in de toekomst. Verbergen kan alleen een beheerder.
create or replace function public.reviews_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_member() then
      raise exception 'Log in met Google om te delen' using errcode = '42501';
    end if;
    if (select count(*) from public.reviews
        where user_id = auth.uid() and created_at > now() - interval '1 day') >= 100 then
      raise exception 'Je deelde vandaag al heel veel; probeer het morgen weer' using errcode = 'P0001';
    end if;
    new.user_id := auth.uid();
    new.hidden := false;
    new.created_at := now();
  else
    new.id := old.id;
    new.user_id := old.user_id;
    new.created_at := old.created_at;
    if not public.is_admin() then
      new.hidden := old.hidden;
    end if;
  end if;
  if new.tasted_on > current_date + 1 then
    raise exception 'Deze datum ligt in de toekomst' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists reviews_before_write on public.reviews;
create trigger reviews_before_write
  before insert or update on public.reviews
  for each row execute function public.reviews_before_write();

alter table public.reviews enable row level security;
revoke all on table public.reviews from anon, authenticated;
grant select (id, user_id, cheese_key, cheese_name, rating, tasted_on, notes, tags, texture, drink, pairing, profile,
              age_days, age_exact, hidden, created_at, updated_at)
  on table public.reviews to anon, authenticated;
-- De app deelt met een upsert op id; daarvoor moet ook id in de update-rechten (de trigger houdt het gelijk).
grant insert (id, cheese_key, cheese_name, rating, tasted_on, notes, tags, texture, drink, pairing, profile, age_days, age_exact),
      update (id, cheese_key, cheese_name, rating, tasted_on, notes, tags, texture, drink, pairing, profile, age_days, age_exact, hidden)
  on table public.reviews to authenticated;
grant delete on table public.reviews to authenticated;

drop policy if exists "recensies zijn openbaar" on public.reviews;
create policy "recensies zijn openbaar" on public.reviews
  for select to anon, authenticated
  using (not hidden);

drop policy if exists "eigen recensies lezen" on public.reviews;
create policy "eigen recensies lezen" on public.reviews
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "beheerders lezen alle recensies" on public.reviews;
create policy "beheerders lezen alle recensies" on public.reviews
  for select to authenticated
  using (public.is_admin());

drop policy if exists "recensie delen" on public.reviews;
create policy "recensie delen" on public.reviews
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_member());

drop policy if exists "eigen recensie bijwerken" on public.reviews;
create policy "eigen recensie bijwerken" on public.reviews
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "beheerders verbergen" on public.reviews;
create policy "beheerders verbergen" on public.reviews
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "eigen recensie intrekken" on public.reviews;
create policy "eigen recensie intrekken" on public.reviews
  for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Meldingen: iedereen met een account kan een recensie één keer melden; alleen beheerders zien ze.
create table if not exists public.review_reports (
  review_id uuid not null references public.reviews (id) on delete cascade,
  reporter uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reason text check (char_length(reason) <= 300),
  created_at timestamptz not null default now(),
  primary key (review_id, reporter)
);

create or replace function public.review_reports_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.review_reports
      where reporter = auth.uid() and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Je meldde vandaag al veel; probeer het morgen weer' using errcode = 'P0001';
  end if;
  new.reporter := auth.uid();
  new.created_at := now();
  return new;
end;
$$;
drop trigger if exists review_reports_before_insert on public.review_reports;
create trigger review_reports_before_insert
  before insert on public.review_reports
  for each row execute function public.review_reports_before_insert();

alter table public.review_reports enable row level security;
revoke all on table public.review_reports from anon, authenticated;
grant insert (review_id, reason) on table public.review_reports to authenticated;
-- Lezen en verwijderen alleen voor beheerders (zie de policies); verwijderen met een filter vraagt leesrecht.
grant select (review_id, reason, created_at), delete on table public.review_reports to authenticated;

drop policy if exists "beheerders lezen meldingen" on public.review_reports;
create policy "beheerders lezen meldingen" on public.review_reports
  for select to authenticated
  using (public.is_admin());

drop policy if exists "melden" on public.review_reports;
create policy "melden" on public.review_reports
  for insert to authenticated
  with check (reporter = auth.uid() and public.is_member());

drop policy if exists "beheerders handelen meldingen af" on public.review_reports;
create policy "beheerders handelen meldingen af" on public.review_reports
  for delete to authenticated
  using (public.is_admin());

-- Eén recensie zoals de app hem toont, met de naam van de proever en hoeveel die in totaal deelde.
create or replace function public.review_json(r public.reviews, p_author text, p_author_count bigint)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', r.id, 'userId', r.user_id, 'cheeseKey', r.cheese_key, 'cheeseName', r.cheese_name,
    'rating', r.rating, 'tastedOn', r.tasted_on, 'notes', r.notes, 'tags', to_jsonb(r.tags),
    'texture', r.texture, 'drink', r.drink, 'pairing', to_jsonb(r.pairing), 'profile', r.profile,
    'ageDays', r.age_days, 'ageExact', r.age_exact, 'createdAt', r.created_at, 'updatedAt', r.updated_at,
    'author', p_author, 'authorCount', p_author_count
  ));
$$;

-- Alles voor de kaaspagina in één keer: aantal, gemiddelde, verdeling over 1 tot 5 sterren en de recensies zelf.
-- Een halve ster telt bij de ster eronder (4,5 bij de vier); 0,5 telt bij één ster.
create or replace function public.cheese_reviews(p_cheese text, p_limit integer default 50)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with visible as (
    select r.* from public.reviews r where r.cheese_key = p_cheese and not r.hidden
  ),
  authors as (
    select r.user_id, count(*) as n
    from public.reviews r
    where not r.hidden and r.user_id in (select user_id from visible)
    group by r.user_id
  ),
  latest as (
    select public.review_json(r, p.name, a.n) as j, r.tasted_on, r.created_at
    from public.reviews r
    join public.profiles p on p.user_id = r.user_id
    join authors a on a.user_id = r.user_id
    where r.cheese_key = p_cheese and not r.hidden
    order by r.tasted_on desc, r.created_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  )
  select jsonb_build_object(
    'count', (select count(*) from visible),
    'average', (select round(avg(rating), 2) from visible),
    'distribution', (
      select jsonb_agg((select count(*) from visible v where greatest(1, floor(v.rating)) = s) order by s)
      from generate_series(1, 5) as s
    ),
    'reviews', coalesce((select jsonb_agg(j order by tasted_on desc, created_at desc) from latest), '[]'::jsonb)
  );
$$;
revoke all on function public.cheese_reviews(text, integer) from public;
grant execute on function public.cheese_reviews(text, integer) to anon, authenticated;

-- Een proever: naam, sinds wanneer, hoeveel recensies en de laatste honderd. Leeg als er geen profiel is.
create or replace function public.reviewer(p_user uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'userId', p.user_id,
    'name', p.name,
    'since', p.created_at,
    'count', (select count(*) from public.reviews r where r.user_id = p.user_id and not r.hidden),
    'reviews', coalesce((
      select jsonb_agg(x.j order by x.tasted_on desc, x.created_at desc)
      from (
        select public.review_json(r, p.name, null) as j, r.tasted_on, r.created_at
        from public.reviews r
        where r.user_id = p.user_id and not r.hidden
        order by r.tasted_on desc, r.created_at desc
        limit 100
      ) x
    ), '[]'::jsonb)
  )
  from public.profiles p
  where p.user_id = p_user;
$$;
revoke all on function public.reviewer(uuid) from public;
grant execute on function public.reviewer(uuid) to anon, authenticated;

-- Voor beheerders: gemelde recensies die nog zichtbaar zijn, met de redenen.
create or replace function public.reported_reviews()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(
           public.review_json(r, p.name, null) || jsonb_build_object('reports', x.n, 'reasons', x.reasons)
           order by x.last desc), '[]'::jsonb)
  from (
    select review_id, count(*) as n, max(created_at) as last,
           coalesce(jsonb_agg(reason) filter (where reason is not null), '[]'::jsonb) as reasons
    from public.review_reports
    group by review_id
  ) x
  join public.reviews r on r.id = x.review_id
  join public.profiles p on p.user_id = r.user_id
  where public.is_admin() and not r.hidden;
$$;
revoke all on function public.reported_reviews() from public, anon;
grant execute on function public.reported_reviews() to authenticated;

-- Account verwijderen: profiel en recensies weg, en ook de inlog (met je e-mailadres) bij Supabase.
-- Lukt dat laatste niet (rechten), dan blijven alleen profiel en recensies weg en zegt de app dat.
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
