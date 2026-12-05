import { useLiveQuery } from 'dexie-react-hooks';
import { RotateCcw, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { loadBoard } from '../db/queries';
import { loadCatalog } from '../lib/catalog';
import { catalogImage, imageUrl } from '../lib/catalogImages';
import { normalize } from '../lib/format';
import { milkLabel, styleLabel } from '../lib/labels';
import { type Answers, answerLabel, filterItems, type MoodItem, nextStep } from '../lib/mood';
import { Thumb } from '../ui/CheeseThumb';
import { Button } from '../ui/controls';
import { EmptyState, Page } from '../ui/layout';
import { ScoreMark } from '../ui/ScoreMark';

const RESULTS_PAGE = 24;

/** Catalogus plus je eigen plank: wat je al had, krijgt je score en smaaknoten mee. */
function useMoodItems() {
  return useLiveQuery(async () => {
    const [catalog, board] = await Promise.all([loadCatalog(), loadBoard()]);
    const items = new Map<string, MoodItem>();
    const byName = new Map<string, string>();
    for (const e of catalog) {
      if (items.has(e.id)) continue;
      items.set(e.id, { key: e.id, name: e.name, href: `/catalogus/${encodeURIComponent(e.id)}`, catalogId: e.id, country: e.country, region: e.region, milkAnimal: e.milkAnimal, style: e.style, pdo: e.pdo });
      const n = normalize(e.name);
      if (!byName.has(n)) byName.set(n, e.id);
    }
    for (const s of board.summaries) {
      const c = s.cheese;
      const id = c.catalogId && items.has(c.catalogId) ? c.catalogId : byName.get(normalize(c.name));
      const base = id ? items.get(id)! : { key: c.id, name: c.name, href: '' };
      items.set(base.key, {
        ...base,
        name: c.name,
        href: `/kaas/${c.id}`,
        // Wat je zelf invulde gaat voor de catalogus.
        country: c.country ?? base.country,
        region: c.region ?? base.region,
        milkAnimal: c.milkAnimal ?? base.milkAnimal,
        style: c.style ?? base.style,
        pdo: c.pdo ?? base.pdo,
        onBoard: true,
        rating: s.avgRating,
        tags: [...new Set(s.tastings.flatMap((t) => t.tags))],
      });
    }
    return [...items.values()];
  }, []);
}

export default function Mood() {
  const items = useMoodItems();
  const [answers, setAnswers] = useState<Answers>({});
  const [limit, setLimit] = useState(RESULTS_PAGE);

  const left = useMemo(() => (items ? filterItems(items, answers) : []), [items, answers]);
  const next = useMemo(() => (items ? nextStep(items, answers) : undefined), [items, answers]);
  if (!items) return null;

  const chosen = Object.entries(answers).filter((e): e is [string, string] => e[1] !== null);
  const steps = Object.keys(answers).length;

  function answer(value: string | null) {
    setAnswers((a) => ({ ...a, [next!.step.id]: value }));
    setLimit(RESULTS_PAGE);
  }
  /** Terug naar een eerdere stap: dat antwoord en alles daarna vervalt. */
  function undoFrom(stepId: string) {
    const keep: Answers = {};
    for (const [k, v] of Object.entries(answers)) {
      if (k === stepId) break;
      keep[k] = v;
    }
    setAnswers(keep);
    setLimit(RESULTS_PAGE);
  }

  return (
    <Page
      back
      wide
      title="Kaasstress"
      actions={
        steps > 0 && (
          <button type="button" onClick={() => undoFrom(Object.keys(answers)[0])} className="flex h-11 items-center gap-1.5 rounded-lg px-3 text-[15px] font-medium text-crust hover:bg-paper">
            <RotateCcw size={17} /> Opnieuw
          </button>
        )
      }
    >
      <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-12">
        {/* Keuzes: op desktop blijft dit staan terwijl de lijst ernaast krimpt. */}
        <div className="lg:sticky lg:top-24">
          {chosen.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-1.5">
              {chosen.map(([k, v]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => undoFrom(k)}
                  className="flex h-9 items-center gap-1 rounded-full bg-crust pr-2.5 pl-3.5 text-[14px] font-medium text-white"
                  aria-label={`${answerLabel(k, v)} weghalen`}
                >
                  {answerLabel(k, v)} <X size={15} />
                </button>
              ))}
            </div>
          )}

          {next ? (
            <>
              <h2 className="font-serif text-[30px] leading-[1.05] text-crust lg:text-[40px]">{next.step.question}</h2>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {next.options.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => answer(o.value)}
                    className="flex min-h-14 min-w-0 items-center justify-between gap-2 rounded-xl bg-paper px-4 text-left transition hover:bg-[#ece7de] active:scale-[0.98]"
                  >
                    <span className="truncate text-[16px] font-semibold text-crust">{o.label}</span>
                    <span className="shrink-0 text-[14px] text-muted tabular-nums">{o.count}</span>
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => answer(null)} className="mt-2 h-11 px-1 text-[15px] font-medium text-muted hover:text-crust">
                Maakt niet uit →
              </button>
            </>
          ) : (
            <h2 className="font-serif text-[30px] leading-[1.05] text-crust lg:text-[40px]">
              {left.length === 0 ? 'Niets meer over' : left.length === 1 ? 'Deze is het' : 'Kies maar uit'}
            </h2>
          )}
        </div>

        <Results items={left} total={items.length} limit={limit} onMore={() => setLimit((l) => l + RESULTS_PAGE)} />
      </div>
    </Page>
  );
}

/** De lijst onder de keuzes: krimpt bij elke keuze, met een balk die laat zien hoeveel er nog over is. */
function Results({ items, total, limit, onMore }: { items: MoodItem[]; total: number; limit: number; onMore: () => void }) {
  const navigate = useNavigate();
  const sorted = useMemo(
    () =>
      [...items].sort(
        (a, b) =>
          (b.rating ?? 0) - (a.rating ?? 0) ||
          Number(!catalogImage(a.catalogId, a.name)) - Number(!catalogImage(b.catalogId, b.name)) ||
          Number(!!a.catalogId?.startsWith('wd-')) - Number(!!b.catalogId?.startsWith('wd-')) ||
          a.name.localeCompare(b.name, 'nl'),
      ),
    [items],
  );
  return (
    <section className="mt-8 lg:mt-0" aria-live="polite">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[15px] text-crust">
          <span className="text-[22px] font-bold tabular-nums">{items.length}</span> {items.length === 1 ? 'kaas' : 'kazen'} over
        </p>
        <p className="text-[13px] text-muted tabular-nums">van {total}</p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper">
        <div className="h-full rounded-full bg-wax transition-[width] duration-500 ease-out" style={{ width: `${Math.max((items.length / total) * 100, items.length ? 1 : 0)}%` }} />
      </div>

      {items.length === 0 ? (
        <EmptyState icon={<X />} title="Geen kaas gevonden" text="Haal een keuze weg om weer meer kazen te zien." />
      ) : (
        <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:gap-x-4">
          {sorted.slice(0, limit).map((i) => {
            const img = catalogImage(i.catalogId, i.name);
            return (
              <button key={i.key} type="button" onClick={() => navigate(i.href)} className="group flex min-w-0 flex-col text-left">
                <div className="relative">
                  <Thumb name={i.name} style={i.style} src={img && imageUrl(img)} className="aspect-[4/3] w-full rounded-xl transition group-hover:brightness-[0.97]" />
                  {i.rating !== undefined && <ScoreMark value={i.rating} className="absolute bottom-1.5 left-1.5" />}
                </div>
                <div className="mt-2 truncate text-[15px] font-semibold text-crust">{i.name}</div>
                <div className="truncate text-[13px] text-muted">{[i.region ?? i.country, styleLabel(i.style), milkLabel(i.milkAnimal)].filter(Boolean).join(' · ')}</div>
              </button>
            );
          })}
        </div>
      )}
      {items.length > limit && (
        <Button variant="secondary" className="mt-6 w-full" onClick={onMore}>
          Meer tonen ({items.length - limit})
        </Button>
      )}
    </section>
  );
}
