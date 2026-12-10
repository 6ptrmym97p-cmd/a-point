-- Beveiliging: voorstellen alleen met een echt account, en triggerfuncties niet via de API.
--
-- - Voorstellen (kaas, maker, verbetering) alleen nog na inloggen met Google. Anonieme accounts konden in bulk
--   worden aangemaakt; zet daarna in Supabase ook Authentication → Sign In / Providers → Allow anonymous sign-ins uit.
-- - Triggerfuncties zijn alleen voor de database zelf. Aanroepen via /rest/v1/rpc kon al niet, maar zo staan ze
--   ook niet meer als openbare functie in de lijst van de Security Advisor. Triggers blijven gewoon werken:
--   Postgres controleert het recht om de functie uit te voeren alleen bij het aanmaken van de trigger.
--
-- Draai dit na 20261210120000_meldingen.sql. Veilig om opnieuw te draaien.

create or replace function public.contributions_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception 'Log in met Google om iets voor te stellen' using errcode = '42501';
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

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
