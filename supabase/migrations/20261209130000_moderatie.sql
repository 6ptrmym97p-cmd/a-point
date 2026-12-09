-- Moderatie van à point: een mail naar de beheerders bij elk nieuw voorstel (een kaasmaker of kaas voor de
-- gedeelde catalogus, of een aanvulling daarop). Gebruikers voegen zelf geen kaasmakers meer toe: ze stellen voor,
-- een beheerder keurt goed in de app (Account > Voorstellen nakijken), en daarna staat de maker in ieders lijst.
--
-- Draai dit na 20261205000000_gedeelde_catalogus.sql. Veilig om opnieuw te draaien.
--
-- De mail gaat via Resend (resend.com) met pg_net, vanuit de database zelf. Zet daarvoor in Supabase onder
-- Project Settings > Vault (of met vault.create_secret) deze geheimen:
--   resend_api_key    de API-sleutel van Resend
--   moderator_email   een of meer adressen, met komma's ertussen
--   mail_from         (optioneel) afzender, bv. 'à point <moderatie@jouwdomein.nl>'. Zonder eigen domein:
--                     'à point <onboarding@resend.dev>'; die mag alleen mailen naar het adres van je Resend-account.
--   app_url           (optioneel) adres van de app, bv. https://kaas.example/, voor een link naar het nakijken
-- Zonder die geheimen gaat er geen mail; voorstellen komen dan alleen in de app binnen. Een mail die mislukt,
-- houdt een voorstel nooit tegen.

do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net is er niet: geen mail bij nieuwe voorstellen (%).', sqlerrm;
end
$$;

create or replace function public.notify_moderators()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_to text;
  v_from text;
  v_url text;
  v_what text;
  v_lines text[];
begin
  begin
    select max(decrypted_secret) filter (where name = 'resend_api_key'),
           max(decrypted_secret) filter (where name = 'moderator_email'),
           max(decrypted_secret) filter (where name = 'mail_from'),
           max(decrypted_secret) filter (where name = 'app_url')
      into v_key, v_to, v_from, v_url
      from vault.decrypted_secrets
     where name in ('resend_api_key', 'moderator_email', 'mail_from', 'app_url');
    if v_key is null or v_to is null then
      return new;
    end if;

    v_what := case
      when new.target is not null then 'Aanvulling op ' || new.target
      when new.kind = 'maker' then 'Nieuwe kaasmaker: ' || coalesce(new.data ->> 'name', '?')
      else 'Nieuwe kaas: ' || coalesce(new.data ->> 'name', '?')
    end;
    v_lines := array[
      v_what,
      '',
      'Gegevens:',
      jsonb_pretty(new.data)
    ];
    if new.note is not null then
      v_lines := v_lines || array['', 'Toelichting:', new.note];
    end if;
    v_lines := v_lines || array[
      '',
      case when v_url is not null
        then 'Nakijken: ' || rtrim(v_url, '/') || '/#/beheer'
        else 'Nakijken kan in de app: Account > Voorstellen nakijken.'
      end
    ];

    perform net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || v_key, 'Content-Type', 'application/json'),
      body := jsonb_build_object(
        'from', coalesce(v_from, 'à point <onboarding@resend.dev>'),
        'to', (select jsonb_agg(btrim(a)) from unnest(string_to_array(v_to, ',')) as a where btrim(a) <> ''),
        'subject', 'à point: ' || v_what,
        'text', array_to_string(v_lines, chr(10))
      )
    );
  exception when others then
    -- De mail is een extraatje: een voorstel komt altijd binnen.
    raise warning 'Geen mail over voorstel %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.notify_moderators() from public, anon, authenticated;

drop trigger if exists contributions_notify on public.contributions;
create trigger contributions_notify
  after insert on public.contributions
  for each row execute function public.notify_moderators();
