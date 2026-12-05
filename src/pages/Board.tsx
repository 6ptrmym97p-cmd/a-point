import { Search, Settings, SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { DiscoverList } from './Discover';
import { type CheeseSummary, useBoard } from '../db/queries';
import type { MilkAnimal, Style } from '../db/types';
import { AGE_GROUPS, ageGroup, formatAge } from '../lib/age';
import { normalize } from '../lib/format';
import { houseOf } from '../lib/house';
import { MILK_ANIMALS, STYLES } from '../lib/labels';
import { Button, ChipSelect, IconButton, Input } from '../ui/controls';
import { CheeseThumb } from '../ui/CheeseThumb';
import { EmptyState, Page, Section } from '../ui/layout';
import { Stars } from '../ui/Stars';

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
      naam: (a, b) => a.cheese.name.localeCompare(b.cheese.name, 'nl'),
    };
    return rows.sort(by[sort]);
  }, [board, query, filters, sort]);

  if (!board) return null;
  const tab = params.get('tab') ?? (board.summaries.length ? 'plank' : 'ontdek');
  const activeFilters = Object.values(filters).filter(Boolean).length;
  const setF = <K extends keyof Filters>(k: K, v: Filters[K]) => setFilters((f) => ({ ...f, [k]: v }));

  return (
    <Page
      wide
      title="Kaasplank"
      actions={
        <span className="lg:hidden">
          <IconButton label="Instellingen" onClick={() => navigate('/instellingen')}>
            <Settings size={22} />
          </IconButton>
        </span>
      }
    >
      <div className="mb-4 grid grid-cols-2 rounded-full border border-line bg-paper p-1 sm:max-w-sm">
        {[
          { key: 'plank', label: `Mijn plank${board.summaries.length ? ` (${board.summaries.length})` : ''}` },
          { key: 'ontdek', label: 'Ontdekken' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setParams({ tab: t.key }, { replace: true })}
            className={`h-10 rounded-full text-[15px] font-semibold transition ${tab === t.key ? 'bg-crust text-paper' : 'text-crust'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'ontdek' ? (
        <DiscoverList />
      ) : board.summaries.length === 0 ? (
        <EmptyState
          icon={<span className="font-serif text-4xl">K</span>}
          title="Je kaasplank is nog leeg"
          text="Sta je bij de kaasboer? Tik op de rode plus en leg je eerste kaas vast."
          action={
            <div className="flex flex-col gap-3">
              <Button onClick={() => navigate('/nieuw')}>Eerste kaas toevoegen</Button>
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
              className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-xl border ${showFilters || activeFilters ? 'border-crust bg-crust text-paper' : 'border-line bg-paper text-crust'}`}
            >
              <SlidersHorizontal size={20} />
              {activeFilters > 0 && (
                <span className="absolute -top-1.5 -right-1.5 grid h-5 w-5 place-items-center rounded-full bg-wax text-[11px] font-bold text-paper">{activeFilters}</span>
              )}
            </button>
          </div>

          {showFilters && (
            <div className="mt-2 space-y-4 rounded-card border border-line bg-paper p-4 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:gap-y-4 lg:space-y-0">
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

          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm text-muted">
              {list.length} {list.length === 1 ? 'kaas' : 'kazen'}
            </span>
            <div className="flex gap-1">
              {SORTS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setSort(s.value)}
                  className={`h-8 rounded-full px-3 text-sm font-medium ${sort === s.value ? 'bg-curd-soft text-crust' : 'text-muted'}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <Section>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-5">
              {list.map((s) => (
                <CheeseCard key={s.cheese.id} s={s} onClick={() => navigate(`/kaas/${s.cheese.id}`)} />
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

function CheeseCard({ s, onClick }: { s: CheeseSummary; onClick: () => void }) {
  const house = houseOf(s.cheese);
  const sub = house || [s.cheese.region, s.cheese.country].filter(Boolean).join(', ');
  return (
    <button type="button" onClick={onClick} className="overflow-hidden rounded-card border border-line bg-paper text-left shadow-[0_1px_2px_rgba(74,51,34,0.05)] transition active:scale-[0.98]">
      <CheeseThumb cheese={s.cheese} className="aspect-square w-full" />
      <div className="p-3">
        <div className="line-clamp-2 font-serif text-[17px] leading-snug text-crust">{s.cheese.name}</div>
        {sub && <div className={`mt-0.5 truncate text-[13px] ${house ? 'font-medium text-crust' : 'text-muted'}`}>{sub}</div>}
        {s.lastAge && <div className="mt-0.5 text-[13px] text-rind">{formatAge(s.lastAge.days)}</div>}
        <div className="mt-2">
          {s.avgRating ? <Stars value={s.avgRating} size={14} showNumber /> : <span className="text-[13px] text-muted">Nog niet geproefd</span>}
        </div>
      </div>
    </button>
  );
}
