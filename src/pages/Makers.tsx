import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUpRight, ChevronRight, Heart, MapPin, Plus, Search, Store } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { alive, db } from '../db/db';
import { loadBoard } from '../db/queries';
import type { CatalogEntry, Maker, Shop } from '../db/types';
import { loadCatalog } from '../lib/catalog';
import { catalogImage, imageUrl } from '../lib/catalogImages';
import { average, compareNl, formatRating, normalize } from '../lib/format';
import { catalogRank } from '../lib/rank';
import { cheesesOfMaker, KIND_LABEL, makerById, makerOfCheese, makerOfEntry, makerPlace, MAKERS } from '../lib/makers';
import { CatalogTile } from '../ui/CatalogTile';
import { SuggestLink } from '../ui/Community';
import { CheeseThumb } from '../ui/CheeseThumb';
import { CheeseTile, TILE_GRID } from '../ui/CheeseTile';
import { Button, ChipSelect, Input } from '../ui/controls';
import { EmptyState, Page, Pill, Section } from '../ui/layout';
import { LoadOnScroll } from '../ui/LoadOnScroll';

const PAGE = 60;
/** De openbare EU-lijsten van erkende bedrijven per lidstaat (TRACES, Europese Commissie). */
const TRACES = 'https://webgate.ec.europa.eu/tracesnt/directory/publication/establishment/index';

/** Per maker: zijn kazen in de catalogus en wat jij van zijn kazen vond. */
function useMakerStats() {
  return useLiveQuery(async () => {
    const [catalog, board, wishes] = await Promise.all([loadCatalog(), loadBoard(), db.wishlist.toArray()]);
    const byMaker = new Map<string, CatalogEntry[]>();
    for (const e of catalog) {
      const m = makerOfEntry(e);
      if (m) byMaker.set(m.id, [...(byMaker.get(m.id) ?? []), e]);
    }
    const ratings = new Map<string, number[]>();
    for (const s of board.summaries) {
      const m = makerOfCheese(s.cheese);
      if (m) ratings.set(m.id, [...(ratings.get(m.id) ?? []), ...s.tastings.map((t) => t.rating)]);
    }
    const onBoard = new Map(board.summaries.filter((s) => s.cheese.catalogId).map((s) => [s.cheese.catalogId!, s]));
    const wished = new Set(alive(wishes).map((w) => w.catalogId).filter(Boolean));
    return { catalog, board, byMaker, ratings, onBoard, wished };
  }, []);
}

/** Een eigen kaasboer (waar je koopt), met wat je er kocht. */
export interface ShopRow {
  shop: Shop;
  bought: number;
  avg?: number;
}

/**
 * Alle kaasboeren en makers om in te bladeren, zoals de wijnhuizen bij Vivino. Zoeken werkt ook op kaas:
 * "Texelse" vindt de makers van Texelse kazen en de kazen zelf. Met `shops` staan je eigen kaasboeren erboven.
 */
export function MakerList({ shops }: { shops?: ShopRow[] }) {
  const data = useMakerStats();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [country, setCountry] = useState<string>();
  const [region, setRegion] = useState<string>();
  const [limit, setLimit] = useState(PAGE);
  const q = normalize(query.trim());

  const countries = useMemo(() => {
    const c = new Map<string, number>();
    MAKERS.forEach((m) => m.country && c.set(m.country, (c.get(m.country) ?? 0) + 1));
    // Nederland voorop, dan de landen met de meeste makers.
    return [...c.entries()]
      .sort((a, b) => Number(b[0] === 'Nederland') - Number(a[0] === 'Nederland') || b[1] - a[1])
      .map(([v]) => ({ value: v, label: v }));
    // data: na bijwerken van de gedeelde catalogus kan de makerslijst gegroeid zijn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  const regions = useMemo(() => {
    if (!country) return [];
    const c = new Map<string, number>();
    MAKERS.forEach((m) => m.country === country && m.region && c.set(m.region, (c.get(m.region) ?? 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => ({ value: v, label: v }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country, data]);

  // Kazen die bij de zoekterm passen, en per maker welke daarvan hij maakt.
  const cheeseHits = useMemo(() => {
    if (!data || q.length < 2) return [];
    return data.catalog
      .filter((e) => normalize(e.name).includes(q) && (!country || e.country === country))
      .sort((a, b) => Number(!makerOfEntry(a)) - Number(!makerOfEntry(b)) || catalogRank(a.id) - catalogRank(b.id) || Number(!catalogImage(a.id)) - Number(!catalogImage(b.id)) || compareNl(a.name, b.name));
  }, [data, q, country]);
  const viaCheese = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const e of cheeseHits) {
      const mk = makerOfEntry(e);
      if (mk) m.set(mk.id, [...(m.get(mk.id) ?? []), e.name]);
    }
    return m;
  }, [cheeseHits]);

  const list = useMemo(() => {
    return MAKERS.filter(
      (m) =>
        (!q || normalize(`${m.name} ${m.place ?? ''} ${m.region ?? ''} ${m.country ?? ''}`).includes(q) || viaCheese.has(m.id)) &&
        (!country || m.country === country) &&
        (!region || m.region === region),
    ).sort(
      // Huizen die je proefde eerst, dan Nederlandse makers, dan wie de meeste kazen heeft.
      (a, b) =>
        (data?.ratings.has(b.id) ? 1 : 0) - (data?.ratings.has(a.id) ? 1 : 0) ||
        (b.country === 'Nederland' ? 1 : 0) - (a.country === 'Nederland' ? 1 : 0) ||
        (data?.byMaker.get(b.id)?.length ?? 0) - (data?.byMaker.get(a.id)?.length ?? 0) ||
        compareNl(a.name, b.name),
    );
    // MAKERS groeit mee met data (gedeelde catalogus).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, country, region, data, viaCheese]);

  const myShops = shops?.filter((r) => !q || normalize(`${r.shop.name} ${r.shop.place ?? ''}`).includes(q));
  const reset = () => setLimit(PAGE);

  return (
    <>
      <div className="relative">
        <Search size={20} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
        <Input
          type="search"
          value={query}
          onChange={(e) => (setQuery(e.target.value), reset())}
          placeholder="Zoek een kaasboer, plaats of kaas"
          aria-label={`Zoek in ${MAKERS.length} kaasboeren en hun kazen`}
          className="pl-11"
        />
      </div>
      <div className="mt-3 space-y-2">
        <ChipSelect scroll options={countries} value={country} onChange={(v) => (setCountry(v), setRegion(undefined), reset())} />
        {regions.length > 1 && <ChipSelect scroll options={regions} value={region} onChange={(v) => (setRegion(v), reset())} />}
      </div>

      {shops && !country && (myShops!.length > 0 || !q) && <YourShops rows={myShops!} />}

      {cheeseHits.length > 0 && data && (
        <Section
          title={`Kazen (${cheeseHits.length})`}
          action={
            cheeseHits.length > 6 && (
              <button
                type="button"
                onClick={() => navigate(`/?tab=ontdek&q=${encodeURIComponent(query.trim())}`)}
                className="flex items-center gap-0.5 text-[15px] font-semibold text-crust underline-offset-4 hover:underline"
              >
                Alle {cheeseHits.length} <ChevronRight size={16} />
              </button>
            )
          }
        >
          <div className={TILE_GRID}>
            {cheeseHits.slice(0, 6).map((e) => {
              const mine = data.onBoard.get(e.id);
              return (
                <CatalogTile
                  key={e.id}
                  e={e}
                  onBoard={!!mine}
                  wished={data.wished.has(e.id)}
                  score={mine?.avgRating}
                  onClick={() => navigate(mine ? `/kaas/${mine.cheese.id}` : `/catalogus/${encodeURIComponent(e.id)}`)}
                />
              );
            })}
          </div>
        </Section>
      )}

      {(shops || cheeseHits.length > 0) && <h2 className="mt-7 font-serif text-xl text-crust">{q ? 'Kaasboeren' : 'Alle kaasboeren en makers'}</h2>}
      <p className={`${shops || cheeseHits.length > 0 ? 'mt-1' : 'mt-3'} text-sm text-muted`}>
        {list.length} {list.length === 1 ? 'kaasboer' : 'kaasboeren'}
        {!q && ' · tik er een aan voor zijn kazen'}
      </p>
      <ul className="mt-2 divide-y divide-line border-y border-line lg:grid lg:grid-cols-2 lg:gap-x-8 lg:divide-y-0 lg:border-0">
        {list.slice(0, limit).map((m) => (
          <li key={m.id} className="lg:border-b lg:border-line">
            <MakerRow
              m={m}
              cheeses={data?.byMaker.get(m.id) ?? []}
              makes={viaCheese.get(m.id)}
              avg={average(data?.ratings.get(m.id) ?? [])}
              onClick={() => navigate(`/maker/${encodeURIComponent(m.id)}`)}
            />
          </li>
        ))}
      </ul>
      {list.length > limit ? (
        <LoadOnScroll shown={limit} onMore={() => setLimit((l) => l + PAGE)} />
      ) : (
        <div className="mt-4">
          <SuggestLink to={`/aanvullen?wat=maker${query.trim() ? `&naam=${encodeURIComponent(query.trim())}` : ''}`}>
            Staat je kaasboer er niet tussen? Stel hem voor
          </SuggestLink>
        </div>
      )}
    </>
  );
}

/** Je eigen kaasboeren, waar je kaas koopt; zonder: een uitnodiging om er een vast te leggen. */
function YourShops({ rows }: { rows: ShopRow[] }) {
  const navigate = useNavigate();
  return (
    <Section
      title="Waar jij koopt"
      action={
        <Button variant="ghost" size="sm" onClick={() => navigate('/kaasboer/nieuw')}>
          <Plus size={16} /> Toevoegen
        </Button>
      }
    >
      {rows.length === 0 ? (
        <p className="text-[15px] text-muted">Leg je eigen kaasboer vast, dan zie je wat je daar kocht en hoe je het vond.</p>
      ) : (
        <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
          {[...rows]
            .sort((a, b) => Number(!!b.shop.favorite) - Number(!!a.shop.favorite) || b.bought - a.bought)
            .map(({ shop, bought, avg }) => (
              <button
                key={shop.id}
                type="button"
                onClick={() => navigate(`/kaasboer/${shop.id}`)}
                className="flex w-60 shrink-0 items-center gap-3 rounded-card bg-paper px-3.5 py-3 text-left transition hover:bg-[#ece7de] active:scale-[0.99] lg:w-auto"
              >
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${shop.favorite ? 'bg-wax/10 text-wax' : 'bg-white text-crust'}`}>
                  {shop.favorite ? <Heart size={19} fill="currentColor" /> : <Store size={19} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold text-crust">{shop.name}</span>
                  <span className="block truncate text-[13px] text-muted">
                    {[shop.place, `${bought} ${bought === 1 ? 'aankoop' : 'aankopen'}`].filter(Boolean).join(' · ')}
                  </span>
                </span>
                {avg !== undefined && <span className="text-[15px] font-bold text-wax">{formatRating(avg)}</span>}
              </button>
            ))}
        </div>
      )}
    </Section>
  );
}

function MakerRow({ m, cheeses, makes, avg, onClick }: { m: Maker; cheeses: CatalogEntry[]; makes?: string[]; avg?: number; onClick: () => void }) {
  const count = cheeses.length;
  // Een paar kazen met foto, zodat je ziet dat er kazen onder dit huis hangen.
  const shown = cheeses.filter((e) => catalogImage(e.id)).slice(0, 3);
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 py-3 text-left transition hover:bg-paper/60 active:bg-paper">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-paper font-serif text-[18px] text-rind">{initials(m.name)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold text-crust">{m.name}</span>
        <span className="block truncate text-[13px] text-muted">
          {[m.kind && KIND_LABEL[m.kind], makerPlace(m)].filter(Boolean).join(' · ')}
          {count > 0 && ` · ${count} ${count === 1 ? 'kaas' : 'kazen'}`}
        </span>
        {makes && <span className="block truncate text-[13px] text-crust">Maakt {makes.slice(0, 3).join(', ')}</span>}
      </span>
      {shown.length > 0 && (
        <span className="flex shrink-0 -space-x-2.5" aria-hidden="true">
          {shown.map((e) => (
            <img key={e.id} src={imageUrl(catalogImage(e.id)!)} alt="" loading="lazy" className="h-8 w-8 rounded-full border-2 border-white bg-paper object-cover" />
          ))}
        </span>
      )}
      {avg !== undefined && <span className="text-[17px] font-bold tracking-[-0.03em] text-wax">{formatRating(avg)}</span>}
      <ChevronRight size={18} className="shrink-0 text-muted" />
    </button>
  );
}

/** Twee letters zonder "Kaasboerderij" (of "Fromagerie", "Caseificio") ervoor: "Kaasboerderij Captein" wordt "CA". */
function initials(name: string): string {
  const rest = name.replace(/^((kaasboerderij|kaasmakerij|boerderij|geitenkaasboerderij|de|het|fromagerie|caseificio|queser[ií]a|k[äa]serei|sennerei|du|des|di|del|della)\s+)+/i, '');
  const words = (rest || name).split(/\s+/);
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
}

/** Een huis met al zijn kazen: wat de catalogus kent en wat jij van dit huis proefde. */
export function MakerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const data = useMakerStats();
  const wished = useLiveQuery(async () => new Set(alive(await db.wishlist.toArray()).map((w) => w.catalogId).filter(Boolean)), []);
  const [find, setFind] = useState('');
  const m = makerById(id);
  if (!data) return null;
  if (!m)
    return (
      <Page back title="Maker">
        <EmptyState icon={<Store />} title="Niet gevonden" />
      </Page>
    );

  const fromCatalog = cheesesOfMaker(m.id, data.catalog);
  const own = data.board.summaries.filter((s) => makerOfCheese(s.cheese)?.id === m.id);
  const ownByCatalog = new Map(own.filter((s) => s.cheese.catalogId).map((s) => [s.cheese.catalogId!, s]));
  const ownOnly = own.filter((s) => !s.cheese.catalogId || !fromCatalog.some((e) => e.id === s.cheese.catalogId));
  const ratings = own.flatMap((s) => s.tastings.map((t) => t.rating));
  const avg = average(ratings);
  const links = [
    m.web && { label: 'Website', href: m.web },
    m.osm && { label: 'Op de kaart', href: `https://www.openstreetmap.org/${m.osm}` },
    m.bron && m.bron !== m.web && { label: 'Bron', href: m.bron },
    m.src === 'traces' && !m.bron && { label: 'EU-lijst', href: TRACES },
  ].filter(Boolean) as { label: string; href: string }[];
  const total = fromCatalog.length + ownOnly.length;
  // Bij een huis met veel kazen: zoeken binnen zijn kazen.
  const f = normalize(find.trim());
  const shownCatalog = f ? fromCatalog.filter((e) => normalize(e.name).includes(f)) : fromCatalog;
  const shownOwn = f ? ownOnly.filter((s) => normalize(s.cheese.name).includes(f)) : ownOnly;

  return (
    <Page
      back
      wide
      footer={
        <Button className="flex-1" onClick={() => navigate(`/nieuw?maker=${encodeURIComponent(m.id)}`)}>
          <Plus size={20} /> Kaas van dit huis
        </Button>
      }
    >
      <div className="lg:flex lg:items-end lg:justify-between lg:gap-10">
        <div className="min-w-0">
          {m.kind && <Pill>{KIND_LABEL[m.kind]}</Pill>}
          <h1 className="mt-2 font-serif text-[32px] leading-[1.05] text-crust lg:text-[46px]">{m.name}</h1>
          {makerPlace(m) && (
            <p className="mt-1.5 flex items-center gap-1.5 text-[17px] text-muted">
              <MapPin size={17} /> {makerPlace(m)}
            </p>
          )}
          {links.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {links.map((l) => (
                <a
                  key={l.label}
                  href={l.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-1 rounded-lg bg-paper px-3 text-[14px] font-medium text-crust hover:bg-[#ece7de]"
                >
                  {l.label} <ArrowUpRight size={14} className="text-muted" />
                </a>
              ))}
            </div>
          )}
        </div>
        {avg !== undefined && (
          <div className="mt-6 flex items-baseline gap-3 border-y border-line py-4 lg:mt-0 lg:min-w-56 lg:border-0 lg:py-0">
            <span className="text-[44px] leading-none font-bold tracking-[-0.03em] text-crust">{formatRating(avg)}</span>
            <span className="text-[14px] text-muted">
              jouw gemiddelde voor dit huis
              <br />
              {ratings.length} {ratings.length === 1 ? 'proefmoment' : 'proefmomenten'}
            </span>
          </div>
        )}
      </div>

      <Section title={total ? `Kazen van dit huis (${total})` : 'Kazen van dit huis'}>
        {total === 0 ? (
          <p className="text-[15px] text-muted">Nog geen kazen van dit huis bekend. Proef je er een, voeg hem dan toe; dan staat hij hier.</p>
        ) : (
          <>
          {total > 9 && (
            <div className="relative mb-4">
              <Search size={20} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
              <Input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={`Zoek in de ${total} kazen van dit huis`} className="pl-11" />
            </div>
          )}
          <div className={TILE_GRID}>
            {shownCatalog.map((e) => {
              const mine = ownByCatalog.get(e.id);
              return (
                <CatalogTile
                  key={e.id}
                  e={e}
                  sub={e.region ?? e.country}
                  onBoard={!!mine}
                  wished={!!wished?.has(e.id)}
                  score={mine?.avgRating}
                  onClick={() => navigate(mine ? `/kaas/${mine.cheese.id}` : `/catalogus/${encodeURIComponent(e.id)}`)}
                />
              );
            })}
            {shownOwn.map((s) => (
              <CheeseTile
                key={s.cheese.id}
                image={<CheeseThumb cheese={s.cheese} className="h-full w-full" />}
                name={s.cheese.name}
                sub="Op je plank"
                score={s.avgRating}
                onClick={() => navigate(`/kaas/${s.cheese.id}`)}
              />
            ))}
          </div>
          </>
        )}
      </Section>

      <div className="mt-8 border-t border-line pt-3">
        <SuggestLink to={`/aanvullen?wat=kaas&maker=${encodeURIComponent(m.id)}`}>Een kaas van dit huis in de catalogus zetten</SuggestLink>
        <SuggestLink to={`/aanvullen?wat=maker&doel=${encodeURIComponent(m.id)}`}>Klopt er iets niet? Vul dit huis aan</SuggestLink>
      </div>
      <p className="mt-6 text-[13px] text-muted">
        {m.src === 'osm'
          ? 'Gegevens: © OpenStreetMap-bijdragers (ODbL).'
          : m.src === 'cokz'
            ? `Erkend zuivelbedrijf volgens het openbare register van het COKZ${m.erk ? ` (erkenningsnummer ${m.erk})` : ''}.`
          : m.src === 'traces'
            ? `Erkend zuivelbedrijf volgens de EU-lijst van erkende zuivelbedrijven in TRACES (Europese Commissie)${m.erk ? `, erkenningsnummer ${m.erk}` : ''}.`
          : m.src === 'wikipedia'
            ? 'Gegevens uit een Wikipedia-lijst (CC BY-SA).'
            : m.src === 'wikidata'
              ? 'Gegevens uit Wikidata (CC0).'
            : m.src === 'gemeenschap'
              ? 'Toegevoegd door gebruikers van à point (CC0).'
              : 'Handmatig toegevoegd; zie de bron.'}
        {m.aangevuld && m.src !== 'gemeenschap' && ' Aangevuld door gebruikers van à point (CC0).'}
      </p>
    </Page>
  );
}
