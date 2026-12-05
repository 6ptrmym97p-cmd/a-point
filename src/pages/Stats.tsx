import { ChartColumn, Heart, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { tastingAge, useBoard } from '../db/queries';
import { AGE_GROUPS, ageGroup } from '../lib/age';
import { average, formatRating } from '../lib/format';
import { houseOf } from '../lib/house';
import { MILK_ANIMALS, STYLES } from '../lib/labels';
import { CheeseThumb } from '../ui/CheeseThumb';
import { Button } from '../ui/controls';
import { Card, EmptyState, Page, Section } from '../ui/layout';
import { Stars } from '../ui/Stars';

interface Row {
  key: string;
  label: string;
  avg: number;
  n: number;
}

function group<T>(items: T[], keyOf: (t: T) => string | undefined, rating: (t: T) => number): Map<string, number[]> {
  const m = new Map<string, number[]>();
  for (const it of items) {
    const k = keyOf(it);
    if (!k) continue;
    m.set(k, [...(m.get(k) ?? []), rating(it)]);
  }
  return m;
}

function rows(m: Map<string, number[]>, labels: { key: string; label: string }[]): Row[] {
  return labels.filter((l) => m.has(l.key)).map((l) => ({ ...l, avg: average(m.get(l.key)!)!, n: m.get(l.key)!.length }));
}

export default function Stats() {
  const board = useBoard();
  const navigate = useNavigate();
  if (!board) return null;

  const tastings = board.summaries.flatMap((s) =>
    s.tastings.map((t) => ({ t, s, age: tastingAge(t, s.purchases), shopId: s.purchases.find((p) => p.id === t.purchaseId)?.shopId })),
  );

  if (tastings.length === 0)
    return (
      <Page title="Jouw smaak">
        <EmptyState
          icon={<ChartColumn size={34} />}
          title="Nog niets te tellen"
          text="Leg proefmomenten vast, dan zie je hier welke kazen, leeftijden en kaasboeren jij het lekkerst vindt."
          action={<Button onClick={() => navigate('/')}>Naar je kaasplank</Button>}
        />
        <FavoriteShops board={board} />
      </Page>
    );

  const rating = (x: (typeof tastings)[number]) => x.t.rating;
  const byAge = rows(
    group(tastings, (x) => (x.age ? ageGroup(x.age.days) : undefined), rating),
    AGE_GROUPS.map((g) => ({ key: g.key, label: g.label })),
  );
  const byMilk = rows(group(tastings, (x) => x.s.cheese.milkAnimal, rating), MILK_ANIMALS.map((m) => ({ key: m.value, label: m.label })));
  const byStyle = rows(group(tastings, (x) => x.s.cheese.style, rating), STYLES.map((m) => ({ key: m.value, label: m.label })));
  const byShop = rows(group(tastings, (x) => x.shopId, rating), board.shops.map((s) => ({ key: s.id, label: s.name }))).sort((a, b) => b.avg - a.avg);

  const houses = [...new Set(tastings.map((x) => houseOf(x.s.cheese)).filter((h): h is string => !!h))];
  const byHouse = rows(group(tastings, (x) => houseOf(x.s.cheese), rating), houses.map((h) => ({ key: h, label: h }))).sort((a, b) => b.avg - a.avg);

  const sweetSpot = [...byAge].sort((a, b) => b.avg - a.avg || b.n - a.n)[0];
  const top = board.summaries
    .filter((s) => s.avgRating !== undefined)
    .sort((a, b) => b.avgRating! - a.avgRating! || b.tastings.length - a.tastings.length)
    .slice(0, 10);
  const tagCounts = [...group(tastings.flatMap((x) => x.t.tags.map((tag) => ({ tag }))), (x) => x.tag, () => 1)]
    .map(([tag, n]) => [tag, n.length] as const)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);

  return (
    <Page wide title="Jouw smaak">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Tile value={String(board.summaries.length)} label={board.summaries.length === 1 ? 'kaas op je plank' : 'kazen op je plank'} />
        <Tile value={String(tastings.length)} label={tastings.length === 1 ? 'proefmoment' : 'proefmomenten'} />
        <Tile value={formatRating(average(tastings.map(rating))!)} label="gemiddelde score" />
        <Tile value={sweetSpot?.label ?? '–'} label="jouw lekkerste leeftijd" small />
      </div>

      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-12 lg:[&>section]:mt-9">
      {byAge.length > 0 && (
        <Section title="Score per leeftijd">
          <Bars rows={byAge} />
          <p className="mt-2 text-sm text-muted">Leeftijd op het moment van eten.</p>
        </Section>
      )}
      {byMilk.length > 0 && (
        <Section title="Score per melkdier">
          <Bars rows={byMilk} />
        </Section>
      )}
      {byStyle.length > 0 && (
        <Section title="Score per stijl">
          <Bars rows={byStyle} />
        </Section>
      )}
      {byHouse.length > 0 && (
        <Section title="Score per huis">
          <Bars rows={byHouse} />
          <p className="mt-2 text-sm text-muted">Maker of affineur, zoals het domaine bij wijn.</p>
        </Section>
      )}
      {byShop.length > 0 && (
        <Section title="Score per kaasboer">
          <Bars rows={byShop} />
        </Section>
      )}

      <FavoriteShops board={board} />

      <Section title="Top 10">
        <div className="space-y-2">
          {top.map((s, i) => (
            <Card key={s.cheese.id} className="flex items-center gap-3 p-2.5 pr-4" onClick={() => navigate(`/kaas/${s.cheese.id}`)}>
              <span className="w-7 text-center font-serif text-xl text-rind tabular-nums">{i + 1}</span>
              <CheeseThumb cheese={s.cheese} className="h-12 w-12 shrink-0 rounded-xl text-[0.7rem]" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-crust">{s.cheese.name}</div>
                {s.cheese.maker && <div className="truncate text-sm text-muted">{s.cheese.maker}</div>}
              </div>
              <Stars value={s.avgRating!} size={13} showNumber />
            </Card>
          ))}
        </div>
      </Section>

      {tagCounts.length > 0 && (
        <Section title="Wat je proeft">
          <div className="flex flex-wrap gap-2">
            {tagCounts.map(([tag, n]) => (
              <span key={tag} className="rounded-full border border-line bg-paper px-3 py-1.5 text-[15px] text-crust">
                {tag} <span className="text-muted">×{n}</span>
              </span>
            ))}
          </div>
        </Section>
      )}
      </div>
    </Page>
  );
}

function FavoriteShops({ board }: { board: NonNullable<ReturnType<typeof useBoard>> }) {
  const navigate = useNavigate();
  const favs = board.shops.filter((s) => s.favorite);
  return (
    <Section
      title="Favoriete kaasboeren"
      action={
        <Button variant="ghost" size="sm" onClick={() => navigate('/kaasboer/nieuw?favoriet')}>
          <Plus size={16} /> Toevoegen
        </Button>
      }
    >
      {favs.length === 0 ? (
        <p className="text-muted">Tik op het hartje bij een kaasboer die je lekker of leuk vindt.</p>
      ) : (
        <div className="space-y-2">
          {favs.map((shop) => {
            const ratings = board.summaries.flatMap((s) =>
              s.tastings.filter((t) => s.purchases.some((p) => p.id === t.purchaseId && p.shopId === shop.id)).map((t) => t.rating),
            );
            const avg = average(ratings);
            return (
              <Card key={shop.id} className="flex items-center gap-3 p-3" onClick={() => navigate(`/kaasboer/${shop.id}`)}>
                <Heart size={20} className="shrink-0 text-wax" fill="currentColor" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-crust">{shop.name}</div>
                  {(shop.place || shop.note) && <div className="truncate text-sm text-muted">{shop.place ?? shop.note}</div>}
                </div>
                {avg !== undefined && <span className="font-semibold text-crust tabular-nums">★ {formatRating(avg)}</span>}
              </Card>
            );
          })}
        </div>
      )}
    </Section>
  );
}

function Tile({ value, label, small }: { value: string; label: string; small?: boolean }) {
  return (
    <Card className="p-4">
      <div className={`font-serif text-crust tabular-nums ${small ? 'text-2xl leading-9' : 'text-4xl'}`}>{value}</div>
      <div className="mt-1 text-sm text-muted">{label}</div>
    </Card>
  );
}

/** Gemiddelde score (0–5) als dunne balk, met het getal en het aantal proefmomenten als tekst. */
function Bars({ rows }: { rows: Row[] }) {
  return (
    <Card className="space-y-3 p-4">
      {rows.map((r) => (
        <div key={r.key} className="flex items-center gap-3" title={`${r.label}: ${formatRating(r.avg)} gemiddeld uit ${r.n} ${r.n === 1 ? 'proefmoment' : 'proefmomenten'}`}>
          <span className="w-24 shrink-0 truncate text-[15px] text-crust">{r.label}</span>
          <div className="relative h-2.5 flex-1 rounded-full bg-curd-soft">
            <div className="absolute inset-y-0 left-0 rounded-full bg-wax" style={{ width: `${(r.avg / 5) * 100}%` }} />
          </div>
          <span className="w-9 text-right font-semibold text-crust tabular-nums">{formatRating(r.avg)}</span>
          <span className="w-8 text-right text-[13px] text-muted tabular-nums">×{r.n}</span>
        </div>
      ))}
    </Card>
  );
}
