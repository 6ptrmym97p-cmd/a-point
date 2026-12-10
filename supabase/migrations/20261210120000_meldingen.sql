-- Stinkerig en meldingen.
--
-- "Proost" heet in de app nu "Zo, dat ziet er stinkerig uit zeg!". Het blijft dezelfde tabel (review_cheers); alleen de
-- meldingen van de database zeggen het nu zo. Nieuw is dat de schrijver van een recensie ziet wie het riep: my_cheers geeft
-- de laatste reacties op je eigen recensies, voor de meldingen in de app. Anderen zien nog steeds alleen hoeveel.
--
-- Draai dit na 20261210000000_ontdekken.sql. Veilig om opnieuw te draaien.

create or replace function public.review_cheers_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception 'Log in met Google om te reageren' using errcode = '42501';
  end if;
  if not exists (select 1 from public.reviews r where r.id = new.review_id and not r.hidden) then
    raise exception 'Deze recensie bestaat niet (meer)' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.reviews r where r.id = new.review_id and r.user_id = auth.uid()) then
    raise exception 'Op je eigen recensie reageer je niet' using errcode = 'P0001';
  end if;
  if (select count(*) from public.review_cheers
      where user_id = auth.uid() and created_at > now() - interval '1 day') >= 500 then
    raise exception 'Je reageerde vandaag al heel vaak; probeer het morgen weer' using errcode = 'P0001';
  end if;
  new.user_id := auth.uid();
  new.created_at := now();
  return new;
end;
$$;

-- De laatste reacties op je eigen recensies, nieuwste eerst: [{ reviewId, cheeseKey, cheese, userId, name, at }].
create or replace function public.my_cheers(p_limit integer default 50)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'reviewId', x.review_id, 'cheeseKey', r.cheese_key, 'cheese', r.cheese_name,
           'userId', x.user_id, 'name', p.name, 'at', x.created_at
         ) order by x.created_at desc, x.user_id), '[]'::jsonb)
  from (
    select c.review_id, c.user_id, c.created_at
    from public.review_cheers c
    join public.reviews mine on mine.id = c.review_id
    where mine.user_id = auth.uid()
    order by c.created_at desc, c.user_id
    limit least(greatest(coalesce(p_limit, 50), 1), 100)
  ) x
  join public.reviews r on r.id = x.review_id
  join public.profiles p on p.user_id = x.user_id;
$$;
revoke all on function public.my_cheers(integer) from public, anon;
grant execute on function public.my_cheers(integer) to authenticated;
