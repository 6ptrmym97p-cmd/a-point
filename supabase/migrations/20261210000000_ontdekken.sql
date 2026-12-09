-- Ontdekken: wat iedereen deelt, de sterren van alle proevers per kaas, en proosten op een recensie.
--
-- - recent_reviews: de nieuwste recensies van iedereen (Ontdekken en Proevers > Iedereen).
-- - cheese_ratings: per kaas het aantal recensies, het gemiddelde en hoeveel er de laatste 30 dagen bij kwamen;
--   voor de sterren op de kaastegels en de toplijsten. Klein genoeg om in één keer op te halen.
-- - review_cheers: "proost" op een recensie, zoals een like. Wie proostte zie je niet; alleen hoeveel, en of jij het deed.
--
-- Draai dit na 20261209140000_kaasplank.sql. Veilig om opnieuw te draaien.

create or replace function public.recent_reviews(p_before timestamptz default null, p_limit integer default 30)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with page as (
    select r.id, r.user_id, r.created_at
    from public.reviews r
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
  select coalesce(jsonb_agg(public.review_json(r, p.name, c.n) order by r.created_at desc, r.id), '[]'::jsonb)
  from page x
  join public.reviews r on r.id = x.id
  join public.profiles p on p.user_id = r.user_id
  join counts c on c.user_id = r.user_id;
$$;
revoke all on function public.recent_reviews(timestamptz, integer) from public;
grant execute on function public.recent_reviews(timestamptz, integer) to anon, authenticated;

-- { "comte": [aantal, gemiddelde, aantal laatste 30 dagen], ... }; verborgen recensies tellen niet mee.
create or replace function public.cheese_ratings()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(x.k, jsonb_build_array(x.n, x.a, x.recent)), '{}'::jsonb)
  from (
    select r.cheese_key as k, count(*) as n, round(avg(r.rating), 2) as a,
           count(*) filter (where r.created_at > now() - interval '30 days') as recent
    from public.reviews r
    where not r.hidden
    group by r.cheese_key
    order by count(*) desc, r.cheese_key
    limit 20000
  ) x;
$$;
revoke all on function public.cheese_ratings() from public;
grant execute on function public.cheese_ratings() to anon, authenticated;

create table if not exists public.review_cheers (
  review_id uuid not null references public.reviews (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);
create index if not exists review_cheers_user on public.review_cheers (user_id, created_at desc);

-- Altijd van wie inlogde, met een weergavenaam; niet op je eigen of een verborgen recensie; hooguit 500 per dag.
create or replace function public.review_cheers_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception 'Log in met Google om te proosten' using errcode = '42501';
  end if;
  if not exists (select 1 from public.reviews r where r.id = new.review_id and not r.hidden) then
    raise exception 'Deze recensie bestaat niet (meer)' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.reviews r where r.id = new.review_id and r.user_id = auth.uid()) then
    raise exception 'Op je eigen recensie proost je niet' using errcode = 'P0001';
  end if;
  if (select count(*) from public.review_cheers
      where user_id = auth.uid() and created_at > now() - interval '1 day') >= 500 then
    raise exception 'Je proostte vandaag al heel vaak; probeer het morgen weer' using errcode = 'P0001';
  end if;
  new.user_id := auth.uid();
  new.created_at := now();
  return new;
end;
$$;
drop trigger if exists review_cheers_before_insert on public.review_cheers;
create trigger review_cheers_before_insert
  before insert on public.review_cheers
  for each row execute function public.review_cheers_before_insert();

alter table public.review_cheers enable row level security;
revoke all on table public.review_cheers from anon, authenticated;
grant insert (review_id), select (review_id, user_id, created_at), delete on table public.review_cheers to authenticated;

drop policy if exists "eigen proost lezen" on public.review_cheers;
create policy "eigen proost lezen" on public.review_cheers
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "proosten" on public.review_cheers;
create policy "proosten" on public.review_cheers
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_member());

drop policy if exists "proost intrekken" on public.review_cheers;
create policy "proost intrekken" on public.review_cheers
  for delete to authenticated
  using (user_id = auth.uid());

-- Voor een lijst recensies: { "<id>": [aantal proosts, of jij proostte] }. Alleen recensies met minstens één proost.
create or replace function public.cheer_counts(p_ids uuid[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(c.review_id, jsonb_build_array(c.n, c.mine)), '{}'::jsonb)
  from (
    select x.review_id, count(*) as n, coalesce(bool_or(x.user_id = auth.uid()), false) as mine
    from public.review_cheers x
    join public.reviews r on r.id = x.review_id and not r.hidden
    where x.review_id = any (coalesce(p_ids[1:200], '{}'))
    group by x.review_id
  ) c;
$$;
revoke all on function public.cheer_counts(uuid[]) from public;
grant execute on function public.cheer_counts(uuid[]) to anon, authenticated;
