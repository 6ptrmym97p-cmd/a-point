import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUpRight, ChevronRight, MapPin, Plus, Search, Store } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { alive, db } from '../db/db';
import { loadBoard } from '../db/queries';
import type { Maker } from '../db/types';
import { loadCatalog } from '../lib/catalog';
import { average, formatRating, normalize } from '../lib/format';
import { cheesesOfMaker, KIND_LABEL, makerById, makerOfCheese, makerOfEntry, makerPlace, MAKERS } from '../lib/makers';
import { CatalogTile } from '../ui/CatalogTile';
import { SuggestLink } from '../ui/Community';
import { CheeseThumb } from '../ui/CheeseThumb';
import { CheeseTile, TILE_GRID } from '../ui/CheeseTile';
import { Button, ChipSelect, Input } from '../ui/controls';
import { EmptyState, Page, Pill, Section } from '../ui/layout';
import { LoadOnScroll } from '../ui/LoadOnScroll';

const PAGE = 60;

/** Per maker: hoeveel kazen de catalogus kent en wat jij van zijn kazen vond. */
function useMakerStats() {
  return useLiveQuery(async () => {
    const [catalog, board] = await Promise.all([loadCatalog(), loadBoard()]);
    const count = new Map<string, number>();
    for (const e of catalog) {
      const m = makerOfEntry(e);
      if (m) count.set(m.id, (count.get(m.id) ?? 0) + 1);
    }
    const ratings = new Map<string, number[]>();
    for (const s of board.summaries) {
      const m = makerOfCheese(s.cheese);
      if (m) ratings.set(m.id, [...(ratings.get(m.id) ?? []), ...s.tastings.map((t) => t.rating)]);
    }
    return { catalog, board, count, ratings };
  }, []);
}

/** Alle makers om in te bladeren, zoals de wijnhuizen bij Vivino. */
export function MakerList() {
  const data = useMakerStats();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [country, setCountry] = useState<string>();
  const [region, setRegion] = useState<string>();
  const [limit, setLimit] = useState(PAGE);

  const countries = useMemo(() => {
    const c = new Map<string, number>();
    MAKERS.forEach((m) => m.country && c.set(m.country, (c.get(m.country) ?? 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => ({ value: v, label: v }));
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

  const list = useMemo(() => {
    const q = normalize(query);
    return MAKERS.filter(
      (m) =>
        (!q || normalize(`${m.name} ${m.place ?? ''} ${m.region ?? ''} ${m.country ?? ''}`).includes(q)) &&
        (!country || m.country === country) &&
        (!region || m.region === region),
    ).sort(
      // Huizen die je proefde eerst, dan Nederlandse makers, dan wie de meeste kazen heeft.
      (a, b) =>
        (data?.ratings.has(b.id) ? 1 : 0) - (data?.ratings.has(a.id) ? 1 : 0) ||
        (b.country === 'Nederland' ? 1 : 0) - (a.country === 'Nederland' ? 1 : 0) ||
        (data?.count.get(b.id) ?? 0) - (data?.count.get(a.id) ?? 0) ||
        a.name.localeCompare(b.name, 'nl'),
    );
  }, [query, country, region, data]);

  return (
    <>
      <div className="relative">
        <Search size={20} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
        <Input
          type="search"
          value={query}
          onChange={(e) => (setQuery(e.target.value), setLimit(PAGE))}
          placeholder={`Zoek in ${MAKERS.length} makers`}
          className="pl-11"
        />
      </div>
      <div className="mt-3 space-y-2">
        <ChipSelect scroll options={countries} value={country} onChange={(v) => (setCountry(v), setRegion(undefined), setLimit(PAGE))} />
        {regions.length > 1 && <ChipSelect scroll options={regions} value={region} onChange={(v) => (setRegion(v), setLimit(PAGE))} />}
      </div>
      <p className="mt-3 text-sm text-muted">
        {list.length} {list.length === 1 ? 'maker' : 'makers'}
      </p>
      <ul className="mt-2 divide-y divide-line border-y border-line lg:grid lg:grid-cols-2 lg:gap-x-8 lg:divide-y-0 lg:border-0">
        {list.slice(0, limit).map((m) => (
          <li key={m.id} className="lg:border-b lg:border-line">
            <MakerRow m={m} count={data?.count.get(m.id) ?? 0} avg={average(data?.ratings.get(m.id) ?? [])} onClick={() => navigate(`/maker/${m.id}`)} />
          </li>
        ))}
      </ul>
      {list.length > limit ? (
        <LoadOnScroll shown={limit} onMore={() => setLimit((l) => l + PAGE)} />
      ) : (
        <div className="mt-4">
          <SuggestLink to={`/aanvullen?wat=maker${query.trim() ? `&naam=${encodeURIComponent(query.trim())}` : ''}`}>
            Staat je maker er niet tussen? Voeg hem toe
          </SuggestLink>
        </div>
      )}
    </>
  );
}

function MakerRow({ m, count, avg, onClick }: { m: Maker; count: number; avg?: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 py-3 text-left transition hover:bg-paper/60 active:bg-paper">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-paper font-serif text-[18px] text-rind">{initials(m.name)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold text-crust">{m.name}</span>
        <span className="block truncate text-[13px] text-muted">
          {[m.kind && KIND_LABEL[m.kind], makerPlace(m)].filter(Boolean).join(' · ')}
          {count > 0 && ` · ${count} ${count === 1 ? 'kaas' : 'kazen'}`}
        </span>
      </span>
      {avg !== undefined && <span className="text-[17px] font-bold tracking-[-0.03em] text-wax">{formatRating(avg)}</span>}
      <ChevronRight size={18} className="shrink-0 text-muted" />
    </button>
  );
}

/** Twee letters zonder "Kaasboerderij" ervoor: "Kaasboerderij Captein" wordt "CA". */
function initials(name: string): string {
  const words = name.replace(/^(kaasboerderij|kaasmakerij|boerderij|geitenkaasboerderij|de|het)\s+/i, '').split(/\s+/);
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
}

/** Een huis met al zijn kazen: wat de catalogus kent en wat jij van dit huis proefde. */
export function MakerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const data = useMakerStats();
  const wished = useLiveQuery(async () => new Set(alive(await db.wishlist.toArray()).map((w) => w.catalogId).filter(Boolean)), []);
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
  ].filter(Boolean) as { label: string; href: string }[];
  const total = fromCatalog.length + ownOnly.length;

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
          <div className={TILE_GRID}>
            {fromCatalog.map((e) => {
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
            {ownOnly.map((s) => (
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
        )}
      </Section>

      <div className="mt-8 border-t border-line pt-3">
        <SuggestLink to={`/aanvullen?wat=kaas&maker=${encodeURIComponent(m.id)}`}>Een kaas van dit huis in de catalogus zetten</SuggestLink>
        <SuggestLink to={`/aanvullen?wat=maker&doel=${encodeURIComponent(m.id)}`}>Klopt er iets niet? Vul dit huis aan</SuggestLink>
      </div>
      <p className="mt-6 text-[13px] text-muted">
        {m.src === 'osm'
          ? 'Gegevens: © OpenStreetMap-bijdragers (ODbL).'
          : m.src === 'wikipedia'
            ? 'Gegevens uit een Wikipedia-lijst (CC BY-SA).'
            : m.src === 'gemeenschap'
              ? 'Toegevoegd door gebruikers van à point (CC0).'
              : 'Handmatig toegevoegd; zie de bron.'}
        {m.aangevuld && m.src !== 'gemeenschap' && ' Aangevuld door gebruikers van à point (CC0).'}
      </p>
    </Page>
  );
}
