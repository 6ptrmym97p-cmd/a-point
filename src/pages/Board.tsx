import { Search, Settings, SlidersHorizontal, SquareCheck, Trash2, X } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { DiscoverList } from './Discover';
import { type CheeseSummary, useBoard } from '../db/queries';
import { supabase } from '../lib/community';
import type { MilkAnimal, Style } from '../db/types';
import { AGE_GROUPS, ageGroup } from '../lib/age';
import { compareNl, normalize } from '../lib/format';
import { houseOf } from '../lib/house';
import { MILK_ANIMALS, STYLES } from '../lib/labels';
import { Button, ChipSelect, IconButton, Input } from '../ui/controls';
import { CheeseThumb } from '../ui/CheeseThumb';
import { EmptyState, Page, Section } from '../ui/layout';
import { CheeseTile, TILE_GRID } from '../ui/CheeseTile';

// De tab Volgend (recensies van wie je volgt) laadt pas als je hem opent.
const FollowingTab = lazy(() => import('./Following'));

type Sort = 'recent' | 'score' | 'naam';
interface Filters {
  style?: Style;
  milk?: MilkAnimal;
  country?: string;
  shop?: string;
  minScore?: string;
  age?: string;
}

const SORTS: { value: Sort; label: string }[] = [
  { value: 'recent', label: 'Recent' },
  { value: 'score', label: 'Score' },
  { value: 'naam', label: 'Naam' },
];
const AGES = AGE_GROUPS.map((g) => ({ value: g.key, label: g.label }));
const SCORES = ['3', '3.5', '4', '4.5'].map((v) => ({ value: v, label: `≥ ${v.replace('.', ',')}★` }));

export default function Board() {
  const board = useBoard();
  const navigate = useNavigate();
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

  const list = useMemo(() => {
    if (!board) return [];
    const q = normalize(query);
    const rows = board.summaries.filter(({ cheese: c, avgRating, shopIds, lastAge, purchases }) => {
      if (q && !normalize([c.name, c.maker, c.affineur, c.region, c.country, ...purchases.map((p) => p.kaasmerkCode)].join(' ')).includes(q)) return false;
      if (filters.style && c.style !== filters.style) return false;
      if (filters.milk && c.milkAnimal !== filters.milk) return false;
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
  const tab = params.get('tab') ?? (board.summaries.length ? 'plank' : 'ontdek');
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
      title="Kaasplank"
      footer={
        picking ? (
          <>
            <Button variant="secondary" onClick={() => setPicked(undefined)}>
              Annuleren
            </Button>
            <Button className="flex-1" disabled={picked.size === 0} onClick={removePicked}>
              <Trash2 size={20} /> {picked.size === 0 ? 'Kies kazen' : `${picked.size === 1 ? '1 kaas' : `${picked.size} kazen`} weghalen`}
            </Button>
          </>
        ) : undefined
      }
      actions={
        <span className="lg:hidden">
          <IconButton label="Instellingen" onClick={() => navigate('/instellingen')}>
            <Settings size={22} />
          </IconButton>
        </span>
      }
    >
      <div className="mb-4 flex gap-6 border-b border-line">
        {[
          { key: 'plank', label: `Mijn plank${board.summaries.length ? ` (${board.summaries.length})` : ''}` },
          { key: 'ontdek', label: 'Ontdekken' },
          ...(supabase ? [{ key: 'volgend', label: 'Volgend' }] : []),
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setParams({ tab: t.key }, { replace: true })}
            className={`-mb-px h-11 border-b-2 text-[16px] font-semibold transition ${tab === t.key ? 'border-wax text-crust' : 'border-transparent text-muted hover:text-crust'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'ontdek' ? (
        <DiscoverList />
      ) : tab === 'volgend' && supabase ? (
        <Suspense fallback={<p className="mt-6 text-center text-muted">Laden…</p>}>
          <FollowingTab />
        </Suspense>
      ) : board.summaries.length === 0 ? (
        <EmptyState
          icon={<span className="font-serif text-4xl">K</span>}
          title="Je kaasplank is nog leeg"
          text="Proef je een kaas? Tik op de rode plus en schrijf je eerste proefnotitie."
          action={
            <div className="flex flex-col gap-3">
              <Button onClick={() => navigate('/nieuw')}>Eerste proefnotitie</Button>
              <Button variant="secondary" onClick={() => setParams({ tab: 'ontdek' }, { replace: true })}>
                Blader door alle kazen
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search size={20} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Zoek kaas, maker, regio, batch" className="pl-11" type="search" />
            </div>
            <button
              type="button"
              aria-label="Filters"
              onClick={() => setShowFilters((v) => !v)}
              className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-xl ${showFilters || activeFilters ? 'bg-crust text-white' : 'bg-paper text-crust'}`}
            >
              <SlidersHorizontal size={20} />
              {activeFilters > 0 && (
                <span className="absolute -top-1.5 -right-1.5 grid h-5 w-5 place-items-center rounded-full bg-wax text-[11px] font-bold text-white">{activeFilters}</span>
              )}
            </button>
          </div>

          {showFilters && (
            <div className="mt-2 space-y-4 rounded-card bg-paper p-4 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:gap-y-4 lg:space-y-0">
              <FilterRow label="Stijl">
                <ChipSelect scroll options={STYLES} value={filters.style} onChange={(v) => setF('style', v)} />
              </FilterRow>
              <FilterRow label="Melkdier">
                <ChipSelect scroll options={MILK_ANIMALS} value={filters.milk} onChange={(v) => setF('milk', v)} />
              </FilterRow>
              {countries.length > 0 && (
                <FilterRow label="Land">
                  <ChipSelect scroll options={countries.map((c) => ({ value: c, label: c }))} value={filters.country} onChange={(v) => setF('country', v)} />
                </FilterRow>
              )}
              {board.shops.length > 0 && (
                <FilterRow label="Kaasboer">
                  <ChipSelect scroll options={board.shops.map((s) => ({ value: s.id, label: s.name }))} value={filters.shop} onChange={(v) => setF('shop', v)} />
                </FilterRow>
              )}
              <FilterRow label="Score">
                <ChipSelect scroll options={SCORES} value={filters.minScore} onChange={(v) => setF('minScore', v)} />
              </FilterRow>
              <FilterRow label="Leeftijd bij het eten">
                <ChipSelect scroll options={AGES} value={filters.age} onChange={(v) => setF('age', v)} />
              </FilterRow>
              {activeFilters > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setFilters({})}>
                  <X size={16} /> Wis filters
                </Button>
              )}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <div className="flex items-center gap-1">
              <span className="text-sm text-muted">
                {picking ? `${picked.size} gekozen` : `${list.length} ${list.length === 1 ? 'kaas' : 'kazen'}`}
              </span>
              <button
                type="button"
                onClick={() => setPicked((p) => (p ? undefined : new Set()))}
                aria-pressed={picking}
                title="Kazen kiezen om van je plank te halen"
                className={`ml-1 inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-sm font-medium ${picking ? 'bg-crust text-white' : 'text-muted hover:text-crust'}`}
              >
                <SquareCheck size={16} aria-hidden /> Kiezen
              </button>
            </div>
            <div className="flex gap-1">
              {SORTS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setSort(s.value)}
                  className={`h-8 rounded-lg px-3 text-sm font-medium ${sort === s.value ? 'bg-paper text-crust' : 'text-muted hover:text-crust'}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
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
            {list.length === 0 && <p className="py-10 text-center text-muted">Geen kazen gevonden.</p>}
          </Section>
        </>
      )}
    </Page>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-sm font-medium text-muted">{label}</div>
      {children}
    </div>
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
