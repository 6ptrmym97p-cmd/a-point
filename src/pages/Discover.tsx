import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ChevronRight, Heart, Plus, Search, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { alive, create, db } from '../db/db';
import type { CatalogEntry, Cheese, MilkAnimal, Style } from '../db/types';
import { fromCatalog, loadCatalog } from '../lib/catalog';
import { catalogImage, imageUrl } from '../lib/catalogImages';
import { normalize } from '../lib/format';
import { MILK_ANIMALS, milkLabel, STYLES, styleLabel } from '../lib/labels';
import { CheeseArt } from '../ui/CheeseArt';
import { Thumb } from '../ui/CheeseThumb';
import { Button, ChipSelect, Input } from '../ui/controls';
import { ImageCredit } from '../ui/ImageCredit';
import { SimilarCheeses } from '../ui/SimilarCheeses';
import { EmptyState, Page, Pill } from '../ui/layout';

const PAGE = 60;

function useDiscoverData() {
  return useLiveQuery(async () => {
    const [catalog, cheeses, wishes] = await Promise.all([loadCatalog(), db.cheeses.toArray(), db.wishlist.toArray()]);
    const onBoard = new Map(alive(cheeses).filter((c) => c.catalogId).map((c) => [c.catalogId!, c.id]));
    const wished = new Set(alive(wishes).map((w) => w.catalogId).filter(Boolean));
    return { catalog, onBoard, wished };
  }, []);
}

/** De hele catalogus om in te bladeren, zonder iets toe te voegen. */
export function DiscoverList() {
  const data = useDiscoverData();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [style, setStyle] = useState<Style>();
  const [milk, setMilk] = useState<MilkAnimal>();
  const [country, setCountry] = useState<string>();
  const [limit, setLimit] = useState(PAGE);

  const countries = useMemo(() => {
    const counts = new Map<string, number>();
    data?.catalog.forEach((e) => e.country && counts.set(e.country, (counts.get(e.country) ?? 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([c]) => ({ value: c, label: c }));
  }, [data]);

  const list = useMemo(() => {
    if (!data) return [];
    const q = normalize(query);
    return data.catalog
      .filter((e) => (!q || normalize(`${e.name} ${e.region ?? ''} ${e.country ?? ''}`).includes(q)) && (!style || e.style === style) && (!milk || e.milkAnimal === milk) && (!country || e.country === country))
      // Bekende kazen (eigen en handmatige lijst) eerst, daarna de rest uit Wikidata; binnen elke groep die met een foto eerst.
      .sort(
        (a, b) =>
          Number(a.id.startsWith('wd-')) - Number(b.id.startsWith('wd-')) ||
          Number(!catalogImage(a.id)) - Number(!catalogImage(b.id)) ||
          a.name.localeCompare(b.name, 'nl'),
      );
  }, [data, query, style, milk, country]);

  if (!data) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => navigate('/zin')}
        className="mb-5 flex w-full items-center gap-2 overflow-hidden rounded-card bg-curd pl-5 text-left text-crust transition hover:brightness-[0.98] active:scale-[0.99] lg:pl-7"
      >
        <span className="min-w-0 flex-1 py-4 lg:py-5">
          <span className="block font-serif text-[24px] leading-tight lg:text-[30px]">Kaasstress?</span>
          <span className="mt-0.5 flex items-center gap-1 text-[15px] font-medium">
            Kies wat je wilt, wij strepen weg <ChevronRight size={16} />
          </span>
        </span>
        <CheeseArt style="halfhard" className="-mr-3 w-32 shrink-0 translate-y-3 lg:w-40" />
      </button>
      <div className="relative">
        <Search size={20} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
        <Input
          type="search"
          value={query}
          onChange={(e) => (setQuery(e.target.value), setLimit(PAGE))}
          placeholder={`Zoek in ${data.catalog.length} kazen`}
          className="pl-11"
        />
      </div>
      <div className="mt-3 space-y-2">
        <ChipSelect scroll options={STYLES} value={style} onChange={(v) => (setStyle(v), setLimit(PAGE))} />
        <ChipSelect scroll options={MILK_ANIMALS} value={milk} onChange={(v) => (setMilk(v), setLimit(PAGE))} />
        <ChipSelect scroll options={countries} value={country} onChange={(v) => (setCountry(v), setLimit(PAGE))} />
      </div>
      <p className="mt-3 text-sm text-muted">
        {list.length} {list.length === 1 ? 'kaas' : 'kazen'}
      </p>
      <div className="mt-1 grid lg:grid-cols-2 lg:gap-x-8">
        {list.slice(0, limit).map((e) => (
          <CatalogRow key={e.id} e={e} onBoard={data.onBoard.has(e.id)} wished={data.wished.has(e.id)} onClick={() => navigate(`/catalogus/${encodeURIComponent(e.id)}`)} />
        ))}
      </div>
      {list.length > limit && (
        <Button variant="secondary" className="mt-4 w-full" onClick={() => setLimit((l) => l + PAGE * 2)}>
          Meer tonen ({list.length - limit})
        </Button>
      )}
    </>
  );
}

function CatalogRow({ e, onBoard, wished, onClick }: { e: CatalogEntry; onBoard: boolean; wished: boolean; onClick: () => void }) {
  const sub = [e.region ?? e.country, styleLabel(e.style), milkLabel(e.milkAnimal)].filter(Boolean).join(' · ');
  const img = catalogImage(e.id);
  return (
    <button type="button" onClick={onClick} className="group flex min-w-0 items-center gap-3 border-b border-line py-3 text-left">
      <Thumb name={e.name} style={e.style} src={img && imageUrl(img)} className="h-16 w-16 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[17px] font-semibold text-crust group-hover:underline group-hover:decoration-line group-hover:underline-offset-4">{e.name}</div>
        {sub && <div className="truncate text-[14px] text-muted">{sub}</div>}
      </div>
      {onBoard && <span className="shrink-0 text-[13px] font-semibold text-wax">Op je plank</span>}
      {!onBoard && wished && <Heart size={18} className="shrink-0 text-wax" fill="currentColor" />}
      {!onBoard && !wished && e.pdo && <Pill tone="line">AOP</Pill>}
    </button>
  );
}

export function CatalogDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const data = useDiscoverData();
  const [justWished, setJustWished] = useState(false);
  if (!data) return null;
  const e = data.catalog.find((x) => x.id === id);
  if (!e)
    return (
      <Page back title="Kaas">
        <EmptyState icon={<Search />} title="Niet gevonden" />
      </Page>
    );
  const boardId = data.onBoard.get(e.id);
  const wished = justWished || data.wished.has(e.id);
  const fromWikidata = e.id.startsWith('wd-');
  const img = catalogImage(e.id);

  /** Beoordelen zonder aankoop: de kaas komt op je plank en je gaat meteen naar het proefmoment. */
  async function rate() {
    const cheese = await create(db.cheeses, { ...fromCatalog(e!) } as Parameters<typeof create<Cheese>>[1]);
    navigate(`/kaas/${cheese.id}/proef`, { replace: true });
  }

  async function wish() {
    await create(db.wishlist, { name: e!.name, catalogId: e!.id });
    setJustWished(true);
  }

  return (
    <Page
      back
      wide
      footer={
        boardId ? (
          <Button className="flex-1" onClick={() => navigate(`/kaas/${boardId}`)}>
            Bekijk op je kaasplank
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={wish} disabled={wished} aria-label={wished ? 'Op verlanglijst' : 'Op verlanglijst zetten'} className="w-14 shrink-0 px-0! sm:w-auto sm:px-6!">
              {wished ? <Check size={20} /> : <Heart size={20} />}
              <span className="hidden sm:inline">{wished ? 'Op verlanglijst' : 'Verlanglijst'}</span>
            </Button>
            <Button variant="secondary" onClick={() => navigate(`/nieuw?catalogus=${encodeURIComponent(e.id)}`)} className="shrink-0 px-5!">
              <Plus size={20} className="hidden sm:block" /> Gekocht
            </Button>
            <Button className="min-w-0 flex-1" onClick={rate}>
              <Star size={20} /> Beoordeel
            </Button>
          </>
        )
      }
    >
      <div className="lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center lg:gap-10">
      {img ? (
        <figure className="mt-2 mb-5 lg:mb-0">
          <div className="relative">
            <Thumb name={e.name} style={e.style} src={imageUrl(img, 640)} large className="aspect-[4/3] w-full rounded-card text-[32px]" />
            <ImageCredit img={img} />
          </div>
        </figure>
      ) : (
        <Thumb name={e.name} style={e.style} className="mt-2 mb-5 aspect-[4/3] w-full rounded-card lg:mb-0" />
      )}
      <div>
      <h1 className="font-serif text-[32px] leading-[1.05] text-crust lg:text-[46px]">{e.name}</h1>
      <p className="mt-1.5 text-[17px] text-muted">{[e.region, e.country].filter(Boolean).join(', ')}</p>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {e.style && <Pill>{styleLabel(e.style)}</Pill>}
        {e.milkAnimal && <Pill>{milkLabel(e.milkAnimal)}</Pill>}
        {e.pdo && <Pill tone="wax">AOP</Pill>}
        {e.isGouda && <Pill>Goudse kaas</Pill>}
      </div>
      {fromWikidata && (
        <p className="mt-6 text-[13px] text-muted">
          Bron:{' '}
          <a className="underline" href={`https://www.wikidata.org/wiki/${e.id.slice(3).toUpperCase()}`} target="_blank" rel="noreferrer">
            Wikidata
          </a>
        </p>
      )}
      </div>
      </div>
      <SimilarCheeses base={e} catalog={data.catalog} />
    </Page>
  );
}
