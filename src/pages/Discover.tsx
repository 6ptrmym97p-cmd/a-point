import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ChevronDown, ChevronRight, Heart, Plus, Search, Star, X } from 'lucide-react';
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { alive, create, db } from '../db/db';
import type { Cheese, MilkAnimal, Rind, Style } from '../db/types';
import { fromCatalog, loadCatalog } from '../lib/catalog';
import { canonicalId } from '../lib/catalogOverlay';
import { catalogImage, imageUrl } from '../lib/catalogImages';
import { catalogRank } from '../lib/rank';
import { locale, t } from '../i18n';
import { cheeseCount, compareNl, formatRating, normalize, reviewCount } from '../lib/format';
import { MILK_ANIMALS, milkLabel, RINDS, rindLabel, STYLES, styleLabel } from '../lib/labels';
import { KIND_LABEL, makerOfEntry, makerPlace, versionsOfSoort } from '../lib/makers';
import { Thumb } from '../ui/CheeseThumb';
import { CatalogTile } from '../ui/CatalogTile';
import { TILE_GRID } from '../ui/CheeseTile';
import { Button, Chip, ChipSelect, FilterButton, FilterPanel, FilterRow, Input, SortPills } from '../ui/controls';
import { ImageCredit } from '../ui/ImageCredit';
import { LoadOnScroll } from '../ui/LoadOnScroll';
import { CheeseInfo } from '../ui/CheeseInfo';
import { CommunityCredit, SuggestLink } from '../ui/Community';
import { SimilarCheeses } from '../ui/SimilarCheeses';
import { Stars } from '../ui/Stars';
import { EmptyState, Page, Pill, Section } from '../ui/layout';
import { rankByRating, useCheeseRatings } from '../lib/social/ratings';
import { useGrapje } from '../lib/grapje';
import { useRequireMember } from '../ui/member';
import { MakerList } from './Makers';

const PAGE = 63;
// Recensies laden pas mee als je een kaas opent; de kaasplank zelf heeft ze niet nodig.
const CommunityReviews = lazy(() => import('../ui/Social').then((m) => ({ default: m.CommunityReviews })));

function useDiscoverData() {
  return useLiveQuery(async () => {
    const [catalog, cheeses, wishes, tastings] = await Promise.all([loadCatalog(), db.cheeses.toArray(), db.wishlist.toArray(), db.tastings.toArray()]);
    // Een kaas kan op je plank staan onder een id dat later is samengevoegd; canonicalId geeft het id dat bleef.
    const onBoard = new Map(alive(cheeses).filter((c) => c.catalogId).map((c) => [canonicalId(c.catalogId!), c.id]));
    const wished = new Set(alive(wishes).map((w) => w.catalogId && canonicalId(w.catalogId)).filter(Boolean));
    const tastedCheeses = new Set(alive(tastings).map((x) => x.cheeseId));
    const tasted = new Set(alive(cheeses).filter((c) => c.catalogId && tastedCheeses.has(c.id)).map((c) => canonicalId(c.catalogId!)));
    return { catalog, onBoard, wished, tasted };
  }, []);
}

/** Ontdekken: alle kazen of alle makers, zonder iets toe te voegen. `top` staat onder het zoekveld zolang je niet zoekt. */
export function DiscoverList({ top }: { top?: ReactNode }) {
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
            {m === 'kazen' ? t('Kazen') : t('Makers')}
          </button>
        ))}
      </div>
      {makers ? <MakerList /> : <CheeseList initialQuery={params.get('q') ?? ''} top={top} />}
    </>
  );
}

function CheeseList({ initialQuery, top }: { initialQuery: string; top?: ReactNode }) {
  const data = useDiscoverData();
  const ratings = useCheeseRatings();
  const navigate = useNavigate();
  const [query, setQuery] = useState(initialQuery);
  const [style, setStyle] = useState<Style>();
  const [rind, setRind] = useState<Rind>();
  const [milk, setMilk] = useState<MilkAnimal>();
  const [country, setCountry] = useState<string>();
  const [guarded, setGuarded] = useState(false);
  const [raw, setRaw] = useState(false);
  const [untasted, setUntasted] = useState(false);
  const [sort, setSort] = useState<'aanbevolen' | 'sterren' | 'az'>('aanbevolen');
  const nietsGevonden = useGrapje('nietsGevonden');
  const [showFilters, setShowFilters] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const scores = useMemo(() => new Map(ratings ? rankByRating(ratings, 1).map((x) => [x.key, x.score]) : []), [ratings]);

  // De landen met de meeste kazen als knoppen; alle landen (zoals op cheese.com) in de keuzelijst ervoor.
  const { countries, allCountries } = useMemo(() => {
    const counts = new Map<string, number>();
    data?.catalog.forEach((e) => e.country && counts.set(e.country, (counts.get(e.country) ?? 0) + 1));
    const byCount = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    return {
      countries: byCount.slice(0, 12).map(([c]) => ({ value: c, label: c })),
      allCountries: byCount.sort((a, b) => compareNl(a[0], b[0])),
    };
  }, [data]);

  const list = useMemo(() => {
    if (!data) return [];
    const q = normalize(query);
    return data.catalog
      .filter(
        (e) =>
          (!q || normalize(`${e.name} ${e.region ?? ''} ${e.country ?? ''} ${makerOfEntry(e)?.name ?? ''}`).includes(q)) &&
          (!style || e.style === style) &&
          (!rind || e.rind === rind) &&
          (!milk || e.milkAnimal === milk) &&
          (!country || e.country === country) &&
          (!guarded || e.pdo || e.pgi) &&
          (!raw || e.raw) &&
          (!untasted || !data.tasted.has(e.id)),
      )
      // Aanbevolen: bekende kazen (eigen, handmatig en van bekende makers) eerst, dan Wikidata, dan de lijsten; binnen elke
      // groep die met een foto eerst. Best beoordeeld: zoals proevers ze waarderen (zie rankByRating), de rest daarna.
      .sort(
        (a, b) =>
          (sort === 'sterren' ? (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0) : 0) ||
          (sort === 'az' ? compareNl(a.name, b.name) : 0) ||
          catalogRank(a.id) - catalogRank(b.id) ||
          Number(!catalogImage(a.id)) - Number(!catalogImage(b.id)) ||
          compareNl(a.name, b.name),
      );
  }, [data, query, style, rind, milk, country, guarded, raw, untasted, sort, scores]);

  if (!data) return null;
  const active = [style, rind, milk, country, guarded, raw, untasted].filter(Boolean).length;
  const reset = () => (
    setStyle(undefined), setRind(undefined), setMilk(undefined), setCountry(undefined), setGuarded(false), setRaw(false), setUntasted(false), setLimit(PAGE)
  );
  // Bovenaan de startpagina (net geproefd, Kaasstress) alleen als je nog niet zoekt of filtert.
  const browsing = !query.trim() && !showFilters && active === 0;
  return (
    <>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={20} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
          <Input
            type="search"
            value={query}
            onChange={(e) => (setQuery(e.target.value), setLimit(PAGE))}
            placeholder={t('Zoek in {n} kazen of op maker', { n: data.catalog.length.toLocaleString(locale) })}
            aria-label={t('Zoek kazen')}
            className="pl-11"
          />
        </div>
        <FilterButton open={showFilters} active={active} onClick={() => setShowFilters((v) => !v)} />
      </div>
      {showFilters && (
        <FilterPanel>
          <FilterRow label={t('Soort')}>
            <ChipSelect scroll options={STYLES} value={style} onChange={(v) => (setStyle(v), setLimit(PAGE))} />
          </FilterRow>
          <FilterRow label={t('Korst')}>
            <ChipSelect scroll options={RINDS} value={rind} onChange={(v) => (setRind(v), setLimit(PAGE))} />
          </FilterRow>
          <FilterRow label={t('Dier')}>
            <ChipSelect scroll options={MILK_ANIMALS} value={milk} onChange={(v) => (setMilk(v), setLimit(PAGE))} />
          </FilterRow>
          <FilterRow label={t('Land')}>
            <div className="chip-scroll no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
              {/* Een gewone keuzelijst is zo breed als de langste landnaam; deze knop is zo breed als wat er gekozen is. */}
              <label
                className={`relative inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border pr-3 pl-4 text-[15px] font-medium transition ${
                  country ? 'border-crust bg-crust text-white' : 'border-transparent bg-paper text-crust hover:border-line'
                }`}
              >
                {country ? t(country) : t('Alle {n} landen', { n: allCountries.length })}
                <ChevronDown size={16} className={country ? 'text-white' : 'text-muted'} aria-hidden />
                <select
                  aria-label={t('Land')}
                  value={country ?? ''}
                  onChange={(ev) => (setCountry(ev.target.value || undefined), setLimit(PAGE))}
                  className="absolute inset-0 cursor-pointer appearance-none opacity-0"
                >
                  <option value="">{t('Alle landen')}</option>
                  {allCountries.map(([c, n]) => (
                    <option key={c} value={c}>
                      {t(c)} ({n.toLocaleString(locale)})
                    </option>
                  ))}
                </select>
              </label>
              {countries.map((c) => (
                <Chip key={c.value} selected={country === c.value} onClick={() => (setCountry(country === c.value ? undefined : c.value), setLimit(PAGE))}>
                  {t(c.label)}
                </Chip>
              ))}
            </div>
          </FilterRow>
          <FilterRow label={t('Alleen')}>
            <div className="flex flex-wrap gap-2">
              <Chip selected={guarded} onClick={() => (setGuarded((g) => !g), setLimit(PAGE))}>
                {t('AOP of IGP')}
              </Chip>
              <Chip selected={raw} onClick={() => (setRaw((r) => !r), setLimit(PAGE))}>
                {t('Rauwe melk')}
              </Chip>
              <Chip selected={untasted} onClick={() => (setUntasted((u) => !u), setLimit(PAGE))}>
                {t('Nog niet geproefd')}
              </Chip>
            </div>
          </FilterRow>
          {active > 0 && (
            <Button variant="ghost" size="sm" onClick={reset}>
              <X size={16} /> {t('Wis filters')}
            </Button>
          )}
        </FilterPanel>
      )}
      {top && browsing && (
        <>
          <div className="mt-8">{top}</div>
          <h2 className="mt-10 font-serif text-[22px] leading-tight text-crust lg:text-[26px]">{t('Alle kazen')}</h2>
        </>
      )}
      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="text-sm text-muted">{cheeseCount(list.length)}</p>
        <SortPills
          options={[
            { value: 'aanbevolen', label: t('Aanbevolen') },
            ...(scores.size > 0 ? [{ value: 'sterren' as const, label: t('Sterren') }] : []),
            { value: 'az', label: 'A–Z' },
          ]}
          value={sort}
          onChange={(v) => (setSort(v), setLimit(PAGE))}
        />
      </div>
      <div className={`mt-3 ${TILE_GRID}`}>
        {list.slice(0, limit).map((e) => (
          <CatalogTile
            key={e.id}
            e={e}
            onBoard={data.onBoard.has(e.id)}
            wished={data.wished.has(e.id)}
            rating={ratings?.get(e.id)}
            onClick={() => navigate(`/catalogus/${encodeURIComponent(e.id)}`)}
          />
        ))}
      </div>
      {list.length === 0 && nietsGevonden && <p className="mt-8 text-center text-muted">{nietsGevonden}</p>}
      {list.length > limit ? (
        <LoadOnScroll shown={limit} onMore={() => setLimit((l) => l + PAGE)} />
      ) : (
        <div className="mt-6">
          <SuggestLink to={`/aanvullen?wat=kaas${query.trim() ? `&naam=${encodeURIComponent(query.trim())}` : ''}`}>
            {t('Kaas niet gevonden? Voeg hem toe')}
          </SuggestLink>
        </div>
      )}
    </>
  );
}

/** Wat alle proevers samen vinden, direct onder de naam; tik om naar de recensies te gaan. */
function RatingSummary({ average, count }: { average: number; count: number }) {
  return (
    <button
      type="button"
      onClick={() => document.getElementById('recensies')?.scrollIntoView({ behavior: 'smooth' })}
      className="mt-3 flex items-center gap-2.5 text-left"
    >
      <span className="font-serif text-[30px] leading-none text-crust">{formatRating(average)}</span>
      <span className="flex flex-col gap-0.5">
        <Stars value={average} size={17} />
        <span className="text-[14px] text-muted underline-offset-4 hover:underline">
          {reviewCount(count)}
        </span>
      </span>
    </button>
  );
}

export function CatalogDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const data = useDiscoverData();
  const [justWished, setJustWished] = useState(false);
  const requireMember = useRequireMember();
  const kapot = useGrapje('kapotteLink');
  const ratings = useCheeseRatings();
  if (!data) return null;
  const e = id ? data.catalog.find((x) => x.id === canonicalId(id)) : undefined;
  if (!e)
    return (
      <Page back title={t('Kaas')}>
        <EmptyState icon={<Search />} title={t('Niet gevonden')} text={kapot} />
      </Page>
    );
  const boardId = data.onBoard.get(e.id);
  const wished = justWished || data.wished.has(e.id);
  const img = catalogImage(e.id);
  const maker = makerOfEntry(e);
  const soort = e.soort ? data.catalog.find((x) => x.id === e.soort) : undefined;
  const rating = ratings?.get(e.id);
  const versions = versionsOfSoort(e.id, data.catalog);

  /** Beoordelen zonder aankoop: de kaas komt op je plank en je gaat meteen naar het proefmoment. */
  async function rate() {
    if (!requireMember(t('Log in om te beoordelen.'))) return;
    const cheese = await create(db.cheeses, { ...fromCatalog(e!) } as Parameters<typeof create<Cheese>>[1]);
    navigate(`/kaas/${cheese.id}/proef`, { replace: true });
  }

  async function wish() {
    if (!requireMember(t('Log in voor je verlanglijst.'))) return;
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
            {t('Bekijk in Mijn kazen')}
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={wish} disabled={wished} aria-label={wished ? t('Op verlanglijst') : t('Op verlanglijst zetten')} className="w-14 shrink-0 px-0! sm:w-auto sm:px-6!">
              {wished ? <Check size={20} /> : <Heart size={20} />}
              <span className="hidden sm:inline">{wished ? t('Op verlanglijst') : t('Verlanglijst')}</span>
            </Button>
            <Button variant="secondary" onClick={() => requireMember(t('Log in om aankopen bij te houden.')) && navigate(`/nieuw?catalogus=${encodeURIComponent(e.id)}`)} className="shrink-0 px-5!">
              <Plus size={20} className="hidden sm:block" /> {t('Gekocht')}
            </Button>
            <Button className="min-w-0 flex-1" onClick={rate}>
              <Star size={20} /> {t('Beoordeel')}
            </Button>
          </>
        )
      }
    >
      <div className="lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center lg:gap-10">
        {img ? (
          <figure className="mt-2 mb-5 lg:mb-0">
            <div className="relative">
              <Thumb name={e.name} style={e.style} rind={e.rind} src={imageUrl(img, 640)} large className="aspect-[4/3] w-full rounded-card text-[32px]" />
              <ImageCredit img={img} />
            </div>
          </figure>
        ) : (
          <Thumb name={e.name} style={e.style} rind={e.rind} className="mt-2 mb-5 aspect-[4/3] w-full rounded-card lg:mb-0" />
        )}
        <div>
          <h1 className="font-serif text-[32px] leading-[1.05] text-crust lg:text-[46px]">{e.name}</h1>
          <p className="mt-1.5 text-[17px] text-muted">{[e.region, e.country && t(e.country)].filter(Boolean).join(', ')}</p>
          {rating && <RatingSummary average={rating.average} count={rating.count} />}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {e.style && <Pill>{styleLabel(e.style)}</Pill>}
            {e.rind && e.rind !== 'geen' && <Pill>{rindLabel(e.rind)}</Pill>}
            {e.milkAnimal && <Pill>{milkLabel(e.milkAnimal)}</Pill>}
            {e.raw && <Pill>{t('Rauwe melk')}</Pill>}
            {e.pdo && <Pill tone="wax">{t('AOP')}</Pill>}
            {e.pgi && <Pill tone="wax">{t('IGP')}</Pill>}
            {e.isGouda && <Pill>{t('Goudse kaas')}</Pill>}
          </div>
          {maker && (
            <button
              type="button"
              onClick={() => navigate(`/maker/${maker.id}`)}
              className="mt-5 flex w-full items-center gap-3 rounded-card bg-paper px-4 py-3 text-left transition hover:bg-[#ece7de] active:scale-[0.99]"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-muted">{maker.kind ? KIND_LABEL[maker.kind] : t('Maker')}</span>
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
              {t('Meer {naam} van andere makers', { naam: soort.name })} <ChevronRight size={16} />
            </button>
          )}
        </div>
      </div>
      {versions.length > 0 && (
        <Section title={t('Gemaakt door')}>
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
      <div id="recensies" className="scroll-mt-20 lg:max-w-3xl lg:scroll-mt-24 [&>section:first-child]:mt-7">
        <Suspense fallback={null}>
          <CommunityReviews cheeseKey={e.id} />
        </Suspense>
        <CheeseInfo catalogId={e.id} name={e.name} gi={e.gi ? { pdo: !!e.pdo, code: e.gi } : undefined} />
      </div>
      <SimilarCheeses base={e} catalog={data.catalog} />
      <div className="mt-8 border-t border-line pt-3 empty:hidden">
        <SuggestLink to={`/aanvullen?wat=kaas&doel=${encodeURIComponent(e.id)}`}>{t('Iets aanvullen of verbeteren')}</SuggestLink>
      </div>
      <CommunityCredit kind={e.community} />
    </Page>
  );
}
