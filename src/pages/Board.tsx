import { Plus, Search, SquareCheck, Trash2, X } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { type CheeseSummary, useBoard } from '../db/queries';
import type { MilkAnimal, Rind, Style } from '../db/types';
import { AGE_GROUPS, ageGroup } from '../lib/age';
import { locale, t, tn } from '../i18n';
import { cheeseCount, compareNl, normalize } from '../lib/format';
import { useGrapje } from '../lib/grapje';
import { houseOf } from '../lib/house';
import { MILK_ANIMALS, RINDS, STYLES } from '../lib/labels';
import { Button, ChipSelect, FilterButton, FilterPanel, FilterRow, Input, SortPills } from '../ui/controls';
import { CheeseArt } from '../ui/CheeseArt';
import { CheeseThumb } from '../ui/CheeseThumb';
import { EmptyState, Page, Section, Tabs } from '../ui/layout';
import { CheeseTile, TILE_GRID } from '../ui/CheeseTile';

// De tabs Verlanglijst en Kaasboeren laden pas als je ze opent.
const ShopsTab = lazy(() => import('./Shops').then((m) => ({ default: m.ShopsTab })));
const WishlistTab = lazy(() => import('./Wishlist').then((m) => ({ default: m.WishlistTab })));

type Sort = 'recent' | 'score' | 'naam';
interface Filters {
  style?: Style;
  rind?: Rind;
  milk?: MilkAnimal;
  raw?: 'rauw';
  country?: string;
  shop?: string;
  minScore?: string;
  age?: string;
}

const SORTS: { value: Sort; label: string }[] = [
  { value: 'recent', get label() { return t('Recent'); } },
  { value: 'score', get label() { return t('Score'); } },
  { value: 'naam', get label() { return t('Naam'); } },
];
const AGES = AGE_GROUPS.map((g) => ({ value: g.key, get label() { return g.label; } }));
const SCORES = ['3', '3.5', '4', '4.5'].map((v) => ({ value: v, label: `≥ ${Number(v).toLocaleString(locale)}★` }));

export default function Board() {
  const board = useBoard();
  const navigate = useNavigate();
  const legePlank = useGrapje('legePlank');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recent');
  const [filters, setFilters] = useState<Filters>({});
  const [showFilters, setShowFilters] = useState(false);
  const [params, setParams] = useSearchParams();
  // Kiesmodus: kazen aantikken en in één keer van je plank halen.
  const [picked, setPicked] = useState<Set<string>>();

  const countries = useMemo(
    () => [...new Set(board?.summaries.map((s) => s.cheese.country).filter((c): c is string => !!c))].sort(),
    [board],
  );
  // Alleen de soorten en korsten die op je plank voorkomen.
  const { styles, rinds, anyRaw } = useMemo(() => {
    const cheeses = board?.summaries.map((s) => s.cheese) ?? [];
    return {
      styles: STYLES.filter((o) => cheeses.some((c) => c.style === o.value)),
      rinds: RINDS.filter((o) => cheeses.some((c) => c.rind === o.value)),
      anyRaw: cheeses.some((c) => c.milkTreatment === 'rauw'),
    };
  }, [board]);

  const list = useMemo(() => {
    if (!board) return [];
    const q = normalize(query);
    const rows = board.summaries.filter(({ cheese: c, avgRating, shopIds, lastAge, purchases }) => {
      if (q && !normalize([c.name, c.maker, c.affineur, c.region, c.country, ...purchases.map((p) => p.kaasmerkCode)].join(' ')).includes(q)) return false;
      if (filters.style && c.style !== filters.style) return false;
      if (filters.rind && c.rind !== filters.rind) return false;
      if (filters.milk && c.milkAnimal !== filters.milk) return false;
      if (filters.raw && c.milkTreatment !== 'rauw') return false;
      if (filters.country && c.country !== filters.country) return false;
      if (filters.shop && !shopIds.includes(filters.shop)) return false;
      if (filters.minScore && (avgRating ?? 0) < Number(filters.minScore)) return false;
      if (filters.age && (!lastAge || ageGroup(lastAge.days) !== filters.age)) return false;
      return true;
    });
    const by: Record<Sort, (a: CheeseSummary, b: CheeseSummary) => number> = {
      recent: (a, b) => b.lastActivity.localeCompare(a.lastActivity) || b.cheese.createdAt - a.cheese.createdAt,
      score: (a, b) => (b.avgRating ?? 0) - (a.avgRating ?? 0),
      naam: (a, b) => compareNl(a.cheese.name, b.cheese.name),
    };
    return rows.sort(by[sort]);
  }, [board, query, filters, sort]);

  if (!board) return null;
  const tab = params.get('tab') ?? 'plank';
  const activeFilters = Object.values(filters).filter(Boolean).length;
  const setF = <K extends keyof Filters>(k: K, v: Filters[K]) => setFilters((f) => ({ ...f, [k]: v }));
  const picking = tab === 'plank' && picked !== undefined;
  const toggle = (id: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  async function removePicked() {
    if (!board || !picked) return;
    // Pas hier laden: het sociale deel hoort niet bij de eerste download van de kaasplank.
    const { removeCheeses } = await import('../db/remove');
    if (await removeCheeses(board.summaries.filter((s) => picked.has(s.cheese.id)).map((s) => s.cheese))) setPicked(undefined);
  }

  return (
    <Page
      wide
      title={t('Mijn kazen')}
      footer={
        picking ? (
          <>
            <Button variant="secondary" onClick={() => setPicked(undefined)}>
              {t('Annuleren')}
            </Button>
            <Button className="flex-1" disabled={picked.size === 0} onClick={removePicked}>
              <Trash2 size={20} /> {picked.size === 0 ? t('Kies kazen') : tn(picked.size, '{n} kaas weghalen', '{n} kazen weghalen')}
            </Button>
          </>
        ) : undefined
      }
    >
      <Tabs
        tabs={[
          { key: 'plank', label: `${t('Geproefd')}${board.summaries.length ? ` (${board.summaries.length})` : ''}` },
          { key: 'verlanglijst', label: t('Verlanglijst') },
          { key: 'kaasboeren', label: t('Kaasboeren') },
        ]}
        value={tab}
        onChange={(key) => setParams(key === 'plank' ? {} : { tab: key }, { replace: true })}
      />
      {tab === 'verlanglijst' || tab === 'kaasboeren' ? (
        <Suspense fallback={<p className="mt-6 text-center text-muted">{t('Laden…')}</p>}>{tab === 'verlanglijst' ? <WishlistTab /> : <ShopsTab />}</Suspense>
      ) : board.summaries.length === 0 ? (
        <EmptyState
          icon={<CheeseArt style="halfhard" className="art h-auto w-32" />}
          title={t('Nog geen kazen geproefd')}
          text={legePlank}
          action={
            <div className="flex flex-col gap-3">
              <Button onClick={() => navigate('/nieuw')}>
                <Plus size={20} /> {t('Nieuwe proefnotitie')}
              </Button>
              <Button variant="secondary" onClick={() => navigate('/')}>
                {t('Ontdek kazen')}
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search size={20} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Zoek kaas, maker, regio, batch')} className="pl-11" type="search" />
            </div>
            <FilterButton open={showFilters} active={activeFilters} onClick={() => setShowFilters((v) => !v)} />
          </div>

          {showFilters && (
            <FilterPanel>
              {styles.length > 1 && (
                <FilterRow label={t('Soort')}>
                  <ChipSelect scroll options={styles} value={filters.style} onChange={(v) => setF('style', v)} />
                </FilterRow>
              )}
              {rinds.length > 1 && (
                <FilterRow label={t('Korst')}>
                  <ChipSelect scroll options={rinds} value={filters.rind} onChange={(v) => setF('rind', v)} />
                </FilterRow>
              )}
              <FilterRow label={t('Dier')}>
                <ChipSelect scroll options={MILK_ANIMALS} value={filters.milk} onChange={(v) => setF('milk', v)} />
              </FilterRow>
              {anyRaw && (
                <FilterRow label={t('Melk')}>
                  <ChipSelect options={[{ value: 'rauw' as const, label: t('Rauwe melk') }]} value={filters.raw} onChange={(v) => setF('raw', v)} />
                </FilterRow>
              )}
              {countries.length > 0 && (
                <FilterRow label={t('Land')}>
                  <ChipSelect scroll options={countries.map((c) => ({ value: c, label: t(c) }))} value={filters.country} onChange={(v) => setF('country', v)} />
                </FilterRow>
              )}
              {board.shops.length > 0 && (
                <FilterRow label={t('Kaasboer')}>
                  <ChipSelect scroll options={board.shops.map((s) => ({ value: s.id, label: s.name }))} value={filters.shop} onChange={(v) => setF('shop', v)} />
                </FilterRow>
              )}
              <FilterRow label={t('Score')}>
                <ChipSelect scroll options={SCORES} value={filters.minScore} onChange={(v) => setF('minScore', v)} />
              </FilterRow>
              <FilterRow label={t('Leeftijd bij het eten')}>
                <ChipSelect scroll options={AGES} value={filters.age} onChange={(v) => setF('age', v)} />
              </FilterRow>
              {activeFilters > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setFilters({})}>
                  <X size={16} /> {t('Wis filters')}
                </Button>
              )}
            </FilterPanel>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <div className="flex items-center gap-1">
              <span className="text-sm text-muted">
                {picking ? t('{n} gekozen', { n: picked.size }) : cheeseCount(list.length)}
              </span>
              <button
                type="button"
                onClick={() => setPicked((p) => (p ? undefined : new Set()))}
                aria-pressed={picking}
                title={t('Kazen kiezen om weg te halen')}
                className={`ml-1 inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-sm font-medium ${picking ? 'bg-crust text-white' : 'text-muted hover:text-crust'}`}
              >
                <SquareCheck size={16} aria-hidden /> {t('Kiezen')}
              </button>
            </div>
            <SortPills options={SORTS} value={sort} onChange={setSort} />
          </div>

          <Section>
            <div className={TILE_GRID}>
              {list.map((s) => (
                <CheeseCard
                  key={s.cheese.id}
                  s={s}
                  selected={picking ? picked.has(s.cheese.id) : undefined}
                  onClick={() => (picking ? toggle(s.cheese.id) : navigate(`/kaas/${s.cheese.id}`))}
                />
              ))}
            </div>
            {list.length === 0 && <p className="py-10 text-center text-muted">{t('Geen kazen gevonden.')}</p>}
          </Section>
        </>
      )}
    </Page>
  );
}

function CheeseCard({ s, selected, onClick }: { s: CheeseSummary; selected?: boolean; onClick: () => void }) {
  return (
    <CheeseTile
      selected={selected}
      image={<CheeseThumb cheese={s.cheese} className="h-full w-full" />}
      name={s.cheese.name}
      sub={houseOf(s.cheese)}
      score={s.avgRating}
      onClick={onClick}
    />
  );
}
