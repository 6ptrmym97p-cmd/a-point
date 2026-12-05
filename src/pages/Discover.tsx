import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ChevronRight, Heart, Plus, Search, Sparkles, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { alive, create, db } from '../db/db';
import type { CatalogEntry, Cheese, MilkAnimal, Style } from '../db/types';
import { fromCatalog, loadCatalog } from '../lib/catalog';
import { catalogImage, imageUrl } from '../lib/catalogImages';
import { normalize } from '../lib/format';
import { MILK_ANIMALS, milkLabel, STYLES, styleLabel } from '../lib/labels';
import { Thumb } from '../ui/CheeseThumb';
import { Button, ChipSelect, Input } from '../ui/controls';
import { ImageCredit } from '../ui/ImageCredit';
import { SimilarCheeses } from '../ui/SimilarCheeses';
import { Card, EmptyState, Page, Pill } from '../ui/layout';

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
        className="mb-4 flex w-full items-center gap-3 rounded-card bg-crust px-4 py-4 text-left text-paper transition hover:bg-ink active:scale-[0.99] lg:px-6 lg:py-5"
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-wax">
          <Sparkles size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-[21px] leading-tight">Kaasstress?</span>
          <span className="block text-[14px] text-paper/75">Waar heb je zin in? Kies tot je kaas overblijft</span>
        </span>
        <ChevronRight size={20} className="text-paper/75" />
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
      <div className="mt-2 grid gap-2 lg:grid-cols-2 lg:gap-3">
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
  const sub = [e.region, e.country].filter(Boolean).join(', ');
  const img = catalogImage(e.id);
  return (
    <Card className="flex items-center gap-3 py-2.5 pr-4 pl-2.5" onClick={onClick}>
      <Thumb name={e.name} style={e.style} src={img && imageUrl(img)} className="h-14 w-14 shrink-0 rounded-xl text-[11px]" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[17px] text-crust">{e.name}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
          {sub && <span>{sub}</span>}
          {e.style && <span>· {styleLabel(e.style)}</span>}
          {e.milkAnimal && <span>· {milkLabel(e.milkAnimal)}</span>}
        </div>
      </div>
      {onBoard && <Pill tone="wax">op je plank</Pill>}
      {!onBoard && wished && <Heart size={18} className="text-wax" fill="currentColor" />}
      {!onBoard && !wished && e.pdo && <Pill tone="line">AOP</Pill>}
      <ChevronRight size={18} className="shrink-0 text-muted" />
    </Card>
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
        <Thumb name={e.name} style={e.style} className="mx-auto mt-2 mb-4 h-24 w-24 rounded-full text-[19px] lg:aspect-[4/3] lg:h-auto lg:w-full lg:rounded-card lg:text-[32px]" />
      )}
      <div>
      <h1 className="text-center font-serif text-[30px] leading-tight text-crust lg:text-left lg:text-[44px] lg:tracking-[-0.02em]">{e.name}</h1>
      <p className="mt-1 text-center text-muted lg:text-left lg:text-[17px]">{[e.region, e.country].filter(Boolean).join(', ')}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-1.5 lg:justify-start">
        {e.style && <Pill>{styleLabel(e.style)}</Pill>}
        {e.milkAnimal && <Pill>{milkLabel(e.milkAnimal)}</Pill>}
        {e.pdo && <Pill tone="wax">AOP</Pill>}
        {e.isGouda && <Pill>Goudse kaas</Pill>}
      </div>
      {fromWikidata && (
        <p className="mt-8 text-center text-sm text-muted lg:text-left">
          Gegevens uit{' '}
          <a className="underline" href={`https://www.wikidata.org/wiki/${e.id.slice(3).toUpperCase()}`} target="_blank" rel="noreferrer">
            Wikidata
          </a>
          . Ontbreekt er iets? Na het toevoegen vul je het zelf aan.
        </p>
      )}
      </div>
      </div>
      <SimilarCheeses base={e} catalog={data.catalog} />
    </Page>
  );
}
