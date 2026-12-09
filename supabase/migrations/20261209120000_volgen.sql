-- Volgen: proevers volgen elkaar, zoals bij een wijnapp. Wie je volgt, zie je terug in de tab Volgend van de app:
-- hun nieuwste recensies, nieuwste eerst. Volgen is eenrichtingsverkeer en zonder goedkeuring; wie wie volgt is
-- openbaar, net als de weergavenaam en de recensies. Je e-mailadres blijft ook hier buiten beeld.
--
-- Wie dat wil, staat niet in de lijst met proevers (profiles.listed = false): dan ben je niet te vinden met zoeken
-- en sta je niet in andermans lijsten van volgers. Recensies die je deelt, blijven wel met je naam zichtbaar.
--
-- Draai dit na 20261209000000_recensies.sql (die maakt profiles en reviews). Zie README, "Recensies".
-- Opnieuw draaien kan geen kwaad.

-- Zichtbaar in de lijst met proevers: standaard aan, uitzetten kan bij het kiezen van een naam en onder Account.
alter table public.profiles add column if not exists listed boolean not null default true;
grant select (listed), insert (listed), update (listed) on table public.profiles to authenticated;

-- Een profiel is te lezen als het in de lijst staat, als het van jezelf is, of als die proever iets deelde
-- (dan staat de naam toch al bij die recensie).
drop policy if exists "profielen zijn openbaar" on public.profiles;
create policy "profielen zijn openbaar" on public.profiles
  for select to anon, authenticated
  using (
    listed
    or user_id = auth.uid()
    or exists (select 1 from public.reviews r where r.user_id = profiles.user_id and not r.hidden)
  );

create table if not exists public.follows (
  follower uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  followee uuid not null references public.profiles (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, followee),
  constraint follow_self check (follower <> followee)
);
create index if not exists follows_followee on public.follows (followee, created_at desc);

-- Altijd van wie inlogde; hooguit 200 keer volgen per dag (tegen spam).
create or replace function public.follows_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception 'Log in met Google om te volgen' using errcode = '42501';
  end if;
  if (select count(*) from public.follows
      where follower = auth.uid() and created_at > now() - interval '1 day') >= 200 then
    raise exception 'Je volgde vandaag al heel veel proevers; probeer het morgen weer' using errcode = 'P0001';
  end if;
  new.follower := auth.uid();
  new.created_at := now();
  return new;
end;
$$;
drop trigger if exists follows_before_insert on public.follows;
create trigger follows_before_insert
  before insert on public.follows
  for each row execute function public.follows_before_insert();

alter table public.follows enable row level security;
revoke all on table public.follows from anon, authenticated;
grant select (follower, followee, created_at) on table public.follows to anon, authenticated;
grant insert (followee), delete on table public.follows to authenticated;

drop policy if exists "volgen is openbaar" on public.follows;
create policy "volgen is openbaar" on public.follows
  for select to anon, authenticated
  using (true);

drop policy if exists "volgen" on public.follows;
create policy "volgen" on public.follows
  for insert to authenticated
  with check (follower = auth.uid() and public.is_member());

drop policy if exists "ontvolgen" on public.follows;
create policy "ontvolgen" on public.follows
  for delete to authenticated
  using (follower = auth.uid());

-- Een proever in een lijst: naam, aantal recensies en volgers, en of jij die volgt.
-- (Met id en naam in plaats van de hele rij: niet elke kolom van profiles is openbaar.)
create or replace function public.person_json(p_user uuid, p_name text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'userId', p_user,
    'name', p_name,
    'count', (select count(*) from public.reviews r where r.user_id = p_user and not r.hidden),
    'followers', (select count(*) from public.follows f where f.followee = p_user),
    'followedByMe', exists (select 1 from public.follows f where f.follower = auth.uid() and f.followee = p_user)
  );
$$;

-- De proeverpagina, nu met volgers, hoeveel die zelf volgt en of jij die volgt.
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
    'followers', (select count(*) from public.follows f where f.followee = p.user_id),
    'following', (select count(*) from public.follows f where f.follower = p.user_id),
    'followedByMe', exists (select 1 from public.follows f where f.follower = auth.uid() and f.followee = p.user_id),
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

-- De tab Volgend: nieuwste recensies van wie jij volgt. Verder bladeren met p_before (createdAt van de laatste).
create or replace function public.follow_feed(p_before timestamptz default null, p_limit integer default 30)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with mine as (
    select f.followee from public.follows f where f.follower = auth.uid()
  ),
  page as (
    select r.id, r.user_id, r.created_at
    from public.reviews r
    join mine m on m.followee = r.user_id
    where not r.hidden and (p_before is null or r.created_at < p_before)
    order by r.created_at desc, r.id
    limit least(greatest(coalesce(p_limit, 30), 1), 100)
  ),
  counts as (
    select r.user_id, count(*) as n
    from public.reviews r
    where not r.hidden and r.user_id in (select user_id from page)
    group by r.user_id
  )
  select jsonb_build_object(
    'following', (select count(*) from mine),
    'reviews', coalesce((
      select jsonb_agg(public.review_json(r, p.name, c.n) order by r.created_at desc, r.id)
      from page x
      join public.reviews r on r.id = x.id
      join public.profiles p on p.user_id = r.user_id
      join counts c on c.user_id = r.user_id
    ), '[]'::jsonb)
  );
$$;
revoke all on function public.follow_feed(timestamptz, integer) from public;
grant execute on function public.follow_feed(timestamptz, integer) to anon, authenticated;

-- Alle proevers die in de lijst staan, of zoeken op naam. Zonder zoekterm: wie het meest deelde eerst, ook wie
-- nog niets deelde, zodat je vanaf het begin anderen kunt volgen. Verder bladeren met p_offset (per 50).
drop function if exists public.find_reviewers(text);
create or replace function public.find_reviewers(p_query text default null, p_offset integer default 0)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select t as term,
           replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_') as pattern
    from (select nullif(btrim(coalesce(p_query, '')), '') as t) x
  ),
  found as (
    select p.user_id, lower(p.name) as lname,
           (select count(*) from public.reviews r where r.user_id = p.user_id and not r.hidden) as n,
           (select count(*) from public.follows f where f.followee = p.user_id) as followers
    from public.profiles p, q
    where p.listed
      and p.user_id is distinct from auth.uid()
      and (q.term is null or (char_length(q.term) >= 2 and p.name ilike '%' || q.pattern || '%'))
  ),
  ranked as (
    select f.user_id,
           row_number() over (order by
             (q.term is not null and f.lname = lower(q.term)) desc,
             (q.term is not null and f.lname like lower(q.pattern) || '%') desc,
             f.n desc,
             f.followers desc,
             f.lname) as pos
    from found f, q
  )
  select coalesce(jsonb_agg(public.person_json(p.user_id, p.name) order by r.pos), '[]'::jsonb)
  from ranked r
  join public.profiles p on p.user_id = r.user_id
  where r.pos > greatest(coalesce(p_offset, 0), 0) and r.pos <= greatest(coalesce(p_offset, 0), 0) + 50;
$$;
revoke all on function public.find_reviewers(text, integer) from public;
grant execute on function public.find_reviewers(text, integer) to anon, authenticated;

-- Wie iemand volgt ('volgend') of wie iemand volgen ('volgers'), nieuwste eerst. Proevers die niet in de lijst
-- willen staan, zie je alleen in je eigen lijsten.
create or replace function public.follow_list(p_user uuid, p_kind text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(public.person_json(p.user_id, p.name) order by f.created_at desc), '[]'::jsonb)
  from (
    select * from public.follows f
    where (p_kind = 'volgers' and f.followee = p_user) or (p_kind = 'volgend' and f.follower = p_user)
    order by f.created_at desc
    limit 500
  ) f
  join public.profiles p on p.user_id = case when p_kind = 'volgers' then f.follower else f.followee end
  where p.listed or p_user = auth.uid() or p.user_id = auth.uid();
$$;
revoke all on function public.follow_list(uuid, text) from public;
grant execute on function public.follow_list(uuid, text) to anon, authenticated;
