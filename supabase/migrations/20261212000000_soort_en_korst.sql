-- Versie 0.15: kazen hebben een soort en een korst. Nieuwe soorten (zacht, pasta filata, pekel, wei, smelt) en het veld
-- 'rind' mogen in een voorstel. De oude soorten 'witte-korst' en 'gewassen-korst' blijven geldig voor wat er al staat;
-- de app leest ze als zachte kaas met die korst.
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
            when 'cheese' then k in ('name', 'country', 'region', 'milkAnimal', 'style', 'rind', 'pdo', 'isGouda', 'raw', 'makerId', 'soort')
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
    and (p_data ->> 'style' is null or p_data ->> 'style' in (
      'vers', 'zacht', 'halfhard', 'hard', 'blauw', 'pasta-filata', 'pekel', 'wei', 'smelt', 'witte-korst', 'gewassen-korst'))
    and (p_data ->> 'rind' is null or p_data ->> 'rind' in ('witte-schimmel', 'gewassen', 'natuurlijk', 'coating', 'geen'))
    and (p_data ->> 'web' is null or p_data ->> 'web' ~ '^https?://[^[:space:]]+$')
    and (p_data ->> 'makerId' is null or p_data ->> 'makerId' ~ '^[a-z0-9][a-z0-9:._-]{0,119}$')
    and (p_data ->> 'soort' is null or p_data ->> 'soort' ~ '^[a-z0-9][a-z0-9:._-]{0,119}$');
$$;
