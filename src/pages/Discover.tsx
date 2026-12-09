import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ChevronRight, Heart, Plus, Search, Star } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { alive, create, db } from '../db/db';
import type { Cheese, MilkAnimal, Style } from '../db/types';
import { fromCatalog, loadCatalog } from '../lib/catalog';
import { catalogImage, imageUrl } from '../lib/catalogImages';
import { catalogRank } from '../lib/rank';
import { compareNl, normalize } from '../lib/format';
import { MILK_ANIMALS, milkLabel, STYLES, styleLabel } from '../lib/labels';
import { KIND_LABEL, makerOfEntry, makerPlace, versionsOfSoort } from '../lib/makers';
import { CheeseArt } from '../ui/CheeseArt';
import { Thumb } from '../ui/CheeseThumb';
import { CatalogTile } from '../ui/CatalogTile';
import { TILE_GRID } from '../ui/CheeseTile';
import { Button, ChipSelect, Input } from '../ui/controls';
import { ImageCredit } from '../ui/ImageCredit';
import { LoadOnScroll } from '../ui/LoadOnScroll';
import { CheeseInfo } from '../ui/CheeseInfo';
import { CommunityCredit, SuggestLink } from '../ui/Community';
import { SimilarCheeses } from '../ui/SimilarCheeses';
import { EmptyState, Page, Pill, Section } from '../ui/layout';
import { MakerList } from './Makers';

const PAGE = 63;
// Recensies laden pas mee als je een kaas opent; de kaasplank zelf heeft ze niet nodig.
const CommunityReviews = lazy(() => import('../ui/Social').then((m) => ({ default: m.CommunityReviews })));

function useDiscoverData() {
  return useLiveQuery(async () => {
    const [catalog, cheeses, wishes] = await Promise.all([loadCatalog(), db.cheeses.toArray(), db.wishlist.toArray()]);
    const onBoard = new Map(alive(cheeses).filter((c) => c.catalogId).map((c) => [c.catalogId!, c.id]));
    const wished = new Set(alive(wishes).map((w) => w.catalogId).filter(Boolean));
    return { catalog, onBoard, wished };
  }, []);
}

/** Ontdekken: alle kazen of alle makers, zonder iets toe te voegen. */
export function DiscoverList() {
  const [params, setParams] = useSearchParams();
  const makers = params.get('wat') === 'makers';
  const setMode = (m: 'kazen' | 'makers') =>
    setParams(
      (p) => {
        if (m === 'makers') p.set('wat', 'makers');
        else p.delete('wat');
        return p;
      },
      { replace: true },
    );
  return (
    <>
      <div className="mb-4 inline-flex rounded-xl bg-paper p-1" role="tablist">
        {(['kazen', 'makers'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={makers === (m === 'makers')}
            onClick={() => setMode(m)}
            className={`h-9 rounded-lg px-4 text-[15px] font-semibold transition ${makers === (m === 'makers') ? 'bg-white text-crust shadow-sm' : 'text-muted hover:text-crust'}`}
          >
            {m === 'kazen' ? 'Kazen' : 'Makers'}
          </button>
        ))}
      </div>
      {makers ? <MakerList /> : <CheeseList initialQuery={params.get('q') ?? ''} />}
    </>
  );
}

function CheeseList({ initialQuery }: { initialQuery: string }) {
  const data = useDiscoverData();
  const navigate = useNavigate();
  const [query, setQuery] = useState(initialQuery);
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
      .filter(
        (e) =>
          (!q || normalize(`${e.name} ${e.region ?? ''} ${e.country ?? ''} ${makerOfEntry(e)?.name ?? ''}`).includes(q)) &&
          (!style || e.style === style) &&
          (!milk || e.milkAnimal === milk) &&
          (!country || e.country === country),
      )
      // Bekende kazen (eigen, handmatig en van bekende makers) eerst, dan Wikidata, dan de lijsten; binnen elke groep die met een foto eerst.
      .sort(
        (a, b) =>
          catalogRank(a.id) - catalogRank(b.id) ||
          Number(!catalogImage(a.id)) - Number(!catalogImage(b.id)) ||
          compareNl(a.name, b.name),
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
          placeholder={`Zoek in ${data.catalog.length} kazen of op maker`}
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
      <div className={`mt-3 ${TILE_GRID}`}>
        {list.slice(0, limit).map((e) => (
          <CatalogTile key={e.id} e={e} onBoard={data.onBoard.has(e.id)} wished={data.wished.has(e.id)} onClick={() => navigate(`/catalogus/${encodeURIComponent(e.id)}`)} />
        ))}
      </div>
      {list.length > limit ? (
        <LoadOnScroll shown={limit} onMore={() => setLimit((l) => l + PAGE)} />
      ) : (
        <div className="mt-6">
          <SuggestLink to={`/aanvullen?wat=kaas${query.trim() ? `&naam=${encodeURIComponent(query.trim())}` : ''}`}>
            Kaas niet gevonden? Zet hem in de catalogus
          </SuggestLink>
        </div>
      )}
    </>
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
  const img = catalogImage(e.id);
  const maker = makerOfEntry(e);
  const soort = e.soort ? data.catalog.find((x) => x.id === e.soort) : undefined;
  const versions = versionsOfSoort(e.id, data.catalog);

  /** Beoordelen zonder aankoop: de kaas komt op je plank en je gaat meteen naar het proefmoment. */
  async function rate() {
    const cheese = await create(db.cheeses, { ...fromCatalog(e!) } as Parameters<typeof create<Cheese>>[1]);
    navigate(`/kaas/${cheese.id}/proef`, { replace: true });
  }

  async function wish() {
    await create(db.wishlist, { name: e!.name, catalogId: e!.id, maker: maker?.name });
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
            {e.raw && <Pill>Rauwe melk</Pill>}
            {e.pdo && <Pill tone="wax">AOP</Pill>}
            {e.isGouda && <Pill>Goudse kaas</Pill>}
          </div>
          {maker && (
            <button
              type="button"
              onClick={() => navigate(`/maker/${maker.id}`)}
              className="mt-5 flex w-full items-center gap-3 rounded-card bg-paper px-4 py-3 text-left transition hover:bg-[#ece7de] active:scale-[0.99]"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-muted">{maker.kind ? KIND_LABEL[maker.kind] : 'Maker'}</span>
                <span className="block truncate text-[17px] font-semibold text-crust">{maker.name}</span>
                {makerPlace(maker) && <span className="block truncate text-[14px] text-muted">{makerPlace(maker)}</span>}
              </span>
              <ChevronRight size={20} className="shrink-0 text-muted" />
            </button>
          )}
          {soort && (
            <button
              type="button"
              onClick={() => navigate(`/catalogus/${encodeURIComponent(soort.id)}`)}
              className="mt-2 flex items-center gap-1 text-[15px] font-medium text-crust underline-offset-4 hover:underline"
            >
              Meer {soort.name} van andere makers <ChevronRight size={16} />
            </button>
          )}
        </div>
      </div>
      {versions.length > 0 && (
        <Section title="Gemaakt door">
          <div className={TILE_GRID}>
            {versions.map((v) => (
              <CatalogTile
                key={v.id}
                e={v}
                title={makerOfEntry(v)?.name}
                sub={makerOfEntry(v) && makerPlace(makerOfEntry(v)!)}
                onBoard={data.onBoard.has(v.id)}
                wished={data.wished.has(v.id)}
                onClick={() => navigate(`/catalogus/${encodeURIComponent(v.id)}`)}
              />
            ))}
          </div>
        </Section>
      )}
      <div className="lg:max-w-3xl [&>section:first-child]:mt-7">
        <Suspense fallback={null}>
          <CommunityReviews cheeseKey={e.id} />
        </Suspense>
        <CheeseInfo catalogId={e.id} name={e.name} />
      </div>
      <SimilarCheeses base={e} catalog={data.catalog} />
      <div className="mt-8 border-t border-line pt-3">
        <SuggestLink to={`/aanvullen?wat=kaas&doel=${encodeURIComponent(e.id)}`}>Klopt er iets niet of weet je meer? Vul aan</SuggestLink>
      </div>
      <CommunityCredit kind={e.community} />
    </Page>
  );
}
