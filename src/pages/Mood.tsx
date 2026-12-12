import { useLiveQuery } from 'dexie-react-hooks';
import { RotateCcw, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { loadBoard } from '../db/queries';
import { canonicalId } from '../lib/catalogOverlay';
import { loadCatalog } from '../lib/catalog';
import { catalogImage, imageUrl } from '../lib/catalogImages';
import { catalogRank } from '../lib/rank';
import { compareNl, normalize } from '../lib/format';
import { useGrapje } from '../lib/grapje';
import { type Answers, answerLabel, filterItems, type MoodItem, nextStep } from '../lib/mood';
import { Thumb } from '../ui/CheeseThumb';
import { EmptyState, Page } from '../ui/layout';
import { CheeseTile } from '../ui/CheeseTile';
import { LoadOnScroll } from '../ui/LoadOnScroll';
import { locale, t } from '../i18n';

const RESULTS_PAGE = 36;

/** Catalogus plus je eigen plank: wat je al had, krijgt je score en smaaknoten mee. */
function useMoodItems() {
  return useLiveQuery(async () => {
    const [catalog, board] = await Promise.all([loadCatalog(), loadBoard()]);
    const items = new Map<string, MoodItem>();
    const byName = new Map<string, string>();
    for (const e of catalog) {
      if (items.has(e.id)) continue;
      items.set(e.id, { key: e.id, name: e.name, href: `/catalogus/${encodeURIComponent(e.id)}`, catalogId: e.id, country: e.country, region: e.region, milkAnimal: e.milkAnimal, style: e.style, rind: e.rind, pdo: e.pdo });
      const n = normalize(e.name);
      if (!byName.has(n)) byName.set(n, e.id);
    }
    for (const s of board.summaries) {
      const c = s.cheese;
      const cid = c.catalogId && canonicalId(c.catalogId);
      const id = cid && items.has(cid) ? cid : byName.get(normalize(c.name));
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
        rind: c.style ? c.rind : base.rind,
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
      title={t('Kaasstress')}
      actions={
        steps > 0 && (
          <button type="button" onClick={() => undoFrom(Object.keys(answers)[0])} className="flex h-11 items-center gap-1.5 rounded-lg px-3 text-[15px] font-medium text-crust hover:bg-paper">
            <RotateCcw size={17} /> {t('Opnieuw')}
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
                  aria-label={t('{keuze} weghalen', { keuze: answerLabel(k, v) })}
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
                {t('Maakt niet uit →')}
              </button>
            </>
          ) : (
            <h2 className="font-serif text-[30px] leading-[1.05] text-crust lg:text-[40px]">
              {left.length === 0 ? t('Niets meer over') : left.length === 1 ? t('Deze is het') : t('Kies maar uit')}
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
  const nietsGevonden = useGrapje('nietsGevonden');
  const sorted = useMemo(
    () =>
      [...items].sort(
        (a, b) =>
          (b.rating ?? 0) - (a.rating ?? 0) ||
          Number(!catalogImage(a.catalogId, a.name)) - Number(!catalogImage(b.catalogId, b.name)) ||
          catalogRank(a.catalogId) - catalogRank(b.catalogId) ||
          compareNl(a.name, b.name),
      ),
    [items],
  );
  return (
    <section className="mt-8 lg:mt-0" aria-live="polite">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[15px] text-crust">
          <span className="text-[22px] font-bold">{items.length.toLocaleString(locale)}</span> {items.length === 1 ? t('kaas over') : t('kazen over')}
        </p>
        <p className="text-[13px] text-muted">{t('van {n}', { n: total.toLocaleString(locale) })}</p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper">
        <div className="h-full rounded-full bg-wax transition-[width] duration-500 ease-out" style={{ width: `${Math.max((items.length / total) * 100, items.length ? 1 : 0)}%` }} />
      </div>

      {items.length === 0 ? (
        <EmptyState icon={<X />} title={t('Geen kaas gevonden')} text={nietsGevonden} />
      ) : (
        <div className="mt-5 grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 lg:gap-x-4">
          {sorted.slice(0, limit).map((i) => {
            const img = catalogImage(i.catalogId, i.name);
            return (
              <CheeseTile
                key={i.key}
                image={<Thumb name={i.name} style={i.style} rind={i.rind} src={img && imageUrl(img)} className="h-full w-full" />}
                name={i.name}
                sub={i.region ?? (i.country && t(i.country))}
                score={i.rating}
                onClick={() => navigate(i.href)}
              />
            );
          })}
        </div>
      )}
      {items.length > limit && <LoadOnScroll shown={limit} onMore={onMore} />}
    </section>
  );
}
