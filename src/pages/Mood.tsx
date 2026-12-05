import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, RotateCcw, Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { loadBoard } from '../db/queries';
import { loadCatalog } from '../lib/catalog';
import { catalogImage, imageUrl } from '../lib/catalogImages';
import { formatRating, normalize } from '../lib/format';
import { milkLabel, styleLabel } from '../lib/labels';
import { type Answers, answerLabel, filterItems, type MoodItem, nextStep } from '../lib/mood';
import { Thumb } from '../ui/CheeseThumb';
import { Button } from '../ui/controls';
import { Card, EmptyState, Page } from '../ui/layout';

const RESULTS_PAGE = 40;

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
  const [showResults, setShowResults] = useState(false);
  const [limit, setLimit] = useState(RESULTS_PAGE);

  const left = useMemo(() => (items ? filterItems(items, answers) : []), [items, answers]);
  const next = useMemo(() => (items ? nextStep(items, answers) : undefined), [items, answers]);
  if (!items) return null;

  const chosen = Object.entries(answers).filter((e): e is [string, string] => e[1] !== null);
  const results = showResults || !next;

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
    setShowResults(false);
  }
  function reset() {
    setAnswers({});
    setShowResults(false);
  }

  return (
    <Page
      back
      wide
      title="Kaasstress"
      actions={
        Object.keys(answers).length > 0 && (
          <button type="button" onClick={reset} className="flex h-11 items-center gap-1.5 px-3 text-[15px] text-crust">
            <RotateCcw size={18} /> Opnieuw
          </button>
        )
      }
      footer={
        !results && (
          <Button className="flex-1" variant="secondary" onClick={() => setShowResults(true)}>
            Toon {left.length} {left.length === 1 ? 'kaas' : 'kazen'}
          </Button>
        )
      }
    >
      {chosen.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {chosen.map(([k, v]) => (
            <button
              key={k}
              type="button"
              onClick={() => undoFrom(k)}
              className="flex h-9 items-center gap-1 rounded-full bg-crust pr-2.5 pl-3.5 text-[14px] font-medium text-paper"
              aria-label={`${answerLabel(k, v)} weghalen`}
            >
              {answerLabel(k, v)} <X size={15} />
            </button>
          ))}
        </div>
      )}

      {!results ? (
        <>
          {chosen.length === 0 && Object.keys(answers).length === 0 && <p className="mb-3 text-[16px] text-crust">Waar heb je zin in? Kies stap voor stap; er vallen steeds meer kazen af.</p>}
          <p className="text-sm text-muted">
            Nog {left.length} {left.length === 1 ? 'kaas' : 'kazen'} · stap {Object.keys(answers).length + 1}
          </p>
          <h2 className="mt-1 mb-4 font-serif text-[28px] leading-tight text-crust lg:mb-6 lg:text-[40px] lg:tracking-[-0.02em]">{next!.step.question}</h2>
          <div className="grid gap-2 lg:grid-cols-2 lg:gap-3">
            {next!.options.map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => answer(o.value)}
                className="flex min-h-14 w-full items-center gap-3 rounded-card border border-line bg-paper px-4 text-left transition hover:border-rind/40 active:scale-[0.99] active:bg-curd-soft lg:min-h-16 lg:px-5"
              >
                <span className="flex-1 text-[17px] text-crust">{o.label}</span>
                <span className="text-[15px] text-muted tabular-nums">{o.count}</span>
                <ChevronRight size={18} className="text-muted" />
              </button>
            ))}
            <button type="button" onClick={() => answer(null)} className="h-12 w-full text-[16px] text-muted underline-offset-4 hover:underline active:underline lg:col-span-2 lg:w-auto lg:justify-self-start lg:px-1">
              Maakt niet uit
            </button>
          </div>
          <p className="mt-6 text-[13px] text-muted">
            Kazen waarvan we iets niet weten, vallen af zodra je daarop kiest. Smaak komt uit je eigen proefnotities.
          </p>
        </>
      ) : (
        <Results items={left} limit={limit} onMore={() => setLimit((l) => l + RESULTS_PAGE)} onBack={next ? () => setShowResults(false) : undefined} />
      )}
    </Page>
  );
}

function Results({ items, limit, onMore, onBack }: { items: MoodItem[]; limit: number; onMore: () => void; onBack?: () => void }) {
  const navigate = useNavigate();
  const sorted = useMemo(
    () =>
      [...items].sort(
        (a, b) =>
          (b.rating ?? 0) - (a.rating ?? 0) ||
          Number(!!a.catalogId?.startsWith('wd-')) - Number(!!b.catalogId?.startsWith('wd-')) ||
          Number(!catalogImage(a.catalogId, a.name)) - Number(!catalogImage(b.catalogId, b.name)) ||
          a.name.localeCompare(b.name, 'nl'),
      ),
    [items],
  );
  if (items.length === 0)
    return <EmptyState icon={<Sparkles />} title="Geen kaas gevonden" text="Haal een keuze weg om weer meer kazen te zien." />;
  return (
    <>
      <div className="flex items-baseline justify-between">
        <h2 className="font-serif text-[24px] text-crust">
          {items.length} {items.length === 1 ? 'kaas' : 'kazen'} voor jou
        </h2>
        {onBack && (
          <button type="button" onClick={onBack} className="h-11 px-1 text-[15px] text-wax">
            Verder kiezen
          </button>
        )}
      </div>
      <div className="mt-3 grid gap-2 lg:grid-cols-2 lg:gap-3">
        {sorted.slice(0, limit).map((i) => {
          const img = catalogImage(i.catalogId, i.name);
          const sub = [i.region ?? i.country, styleLabel(i.style), milkLabel(i.milkAnimal)].filter(Boolean).join(' · ');
          return (
            <Card key={i.key} className="flex items-center gap-3 py-2.5 pr-4 pl-2.5" onClick={() => navigate(i.href)}>
              <Thumb name={i.name} style={i.style} src={img && imageUrl(img)} className="h-14 w-14 shrink-0 rounded-xl text-[11px]" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[17px] text-crust">{i.name}</div>
                {sub && <div className="truncate text-[13px] text-muted">{sub}</div>}
              </div>
              {i.rating !== undefined ? (
                <span className="font-serif text-[18px] text-wax tabular-nums">{formatRating(i.rating)}</span>
              ) : (
                i.onBoard && <span className="text-[13px] text-wax">op je plank</span>
              )}
              <ChevronRight size={18} className="shrink-0 text-muted" />
            </Card>
          );
        })}
      </div>
      {items.length > limit && (
        <Button variant="secondary" className="mt-4 w-full" onClick={onMore}>
          Meer tonen ({items.length - limit})
        </Button>
      )}
    </>
  );
}
