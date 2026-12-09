import { ChevronRight, Pencil, Plus, Send, Trash2, Users, Utensils } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { removeCheese } from '../db/remove';
import { tastingAge, useCheese } from '../db/queries';
import type { Cheese, Purchase, Shop, Tasting } from '../db/types';
import { ageOn, formatStatedAge } from '../lib/age';
import { average, formatDate, formatEuro, today } from '../lib/format';
import { AgeBadge } from '../ui/AgeBadge';
import { PhotoGallery } from '../ui/PhotoGallery';
import { StinkertjeSheet } from '../ui/StinkertjeSheet';
import { compareHouses, type HouseRow, houseOf } from '../lib/house';
import { makerOfCheese } from '../lib/makers';
import { milkLabel, PROFILE_AXES, styleLabel, treatmentLabel } from '../lib/labels';
import { Button, IconButton, ProfileBar } from '../ui/controls';
import { Thumb } from '../ui/CheeseThumb';
import { useAllMakers, useCheeseImage } from '../ui/hooks';
import { ImageCredit } from '../ui/ImageCredit';
import { SimilarCheeses } from '../ui/SimilarCheeses';
import { CheeseInfo } from '../ui/CheeseInfo';
import { ShareCheeseCard } from '../ui/Community';
import { Card, EmptyState, Page, Pill, Section } from '../ui/layout';
import { Stars } from '../ui/Stars';
import { cheeseKeyOf } from '../lib/social/review';
import { CommunityReviews } from '../ui/Social';

export default function CheeseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const data = useCheese(id);
  const [sharing, setSharing] = useState(false);

  if (data === undefined) return null;
  const s = data?.summary;
  if (!s)
    return (
      <Page back title="Kaas">
        <EmptyState icon={<Utensils />} title="Niet gevonden" text="Deze kaas bestaat niet (meer)." />
      </Page>
    );

  const { cheese, tastings, purchases } = s;
  const shopById = data.shopById;
  const origin = [cheese.region, cheese.country].filter(Boolean).join(', ');
  const profile = PROFILE_AXES.map((a) => ({
    ...a,
    value: average(tastings.map((t) => t.profile?.[a.key]).filter((v): v is number => v !== undefined)),
  })).filter((a) => a.value !== undefined);
  const tagCounts = countTags(tastings);
  const textures = countTags(tastings.map((t) => ({ ...t, tags: t.texture ? [t.texture] : [] })));

  return (
    <Page
      back
      wide
      actions={
        <>
          <IconButton label="Bewerken" onClick={() => navigate(`/kaas/${cheese.id}/bewerken`)}>
            <Pencil size={20} />
          </IconButton>
          <IconButton
            label="Van je plank halen"
            onClick={async () => {
              if (await removeCheese(cheese)) navigate('/?tab=plank', { replace: true });
            }}
          >
            <Trash2 size={20} />
          </IconButton>
        </>
      }
      footer={
        <>
          <Button variant="secondary" aria-label="Stuur een stinkertje" onClick={() => setSharing(true)}>
            <Send size={20} /> Stinkertje
          </Button>
          <Button className="flex-1" onClick={() => navigate(`/kaas/${cheese.id}/proef`)}>
            Proef
          </Button>
        </>
      }
    >
      <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-12">
      <div className="lg:sticky lg:top-24">
      <CheeseHeader cheese={cheese} origin={origin} onAddHouse={() => navigate(`/kaas/${cheese.id}/bewerken`)} />

      <div className="mt-4 flex flex-wrap gap-1.5">
        {cheese.style && <Pill>{styleLabel(cheese.style)}</Pill>}
        {cheese.milkAnimal && <Pill>{milkLabel(cheese.milkAnimal)}</Pill>}
        {cheese.milkTreatment && <Pill tone={cheese.milkTreatment === 'rauw' ? 'herb' : 'curd'}>{treatmentLabel(cheese.milkTreatment)}</Pill>}
        {cheese.pdo && <Pill tone="wax">AOP</Pill>}
        {textures[0] && <Pill tone="line">Textuur: {textures[0][0]}</Pill>}
      </div>

      <div className="mt-5 flex items-center gap-4 border-y border-line py-4">
        <div className="text-[44px] leading-none font-bold tracking-[-0.03em] text-crust">
          {s.avgRating ? s.avgRating.toLocaleString('nl-NL', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) : '–'}
        </div>
        <div>
          <Stars value={s.avgRating ?? 0} size={22} />
          <div className="mt-1 text-sm text-muted">
            {tastings.length === 0 ? 'Nog niet geproefd' : `${tastings.length} ${tastings.length === 1 ? 'proefmoment' : 'proefmomenten'}`}
          </div>
        </div>
      </div>

      {profile.length > 0 && (
        <Section title="Smaakprofiel">
          <div className="space-y-4">
            {profile.map((a) => (
              <ProfileBar key={a.key} left={a.left} right={a.right} value={a.value!} />
            ))}
          </div>
        </Section>
      )}

      {tagCounts.length > 0 && (
        <Section title="Smaaknoten">
          <div className="flex flex-wrap gap-2">
            {tagCounts.map(([tag, n]) => (
              <span key={tag} className="rounded-lg bg-paper px-3 py-1.5 text-[15px] text-crust">
                {tag}
                {n > 1 && <span className="ml-1 text-muted">×{n}</span>}
              </span>
            ))}
          </div>
        </Section>
      )}

      </div>
      <div className="max-lg:[&>section:first-child]:mt-7">
      <HouseComparison rows={compareHouses(cheese, data.summaries, shopById)} current={cheese.id} onOpen={(id) => navigate(`/kaas/${id}`)} />

      <Section title="Proefmomenten">
        {tastings.length === 0 ? (
          <p className="text-muted">Proef hem en geef hem sterren.</p>
        ) : (
          <div className="space-y-3">
            {tastings.map((t) => (
              <TastingCard key={t.id} t={t} gouda={cheese.isGouda} purchases={purchases} onClick={() => navigate(`/proef/${t.id}`)} />
            ))}
          </div>
        )}
      </Section>

      <CommunityReviews cheeseKey={cheeseKeyOf(cheese)} />

      <Section
        title="Aankopen"
        action={
          <Button variant="ghost" size="sm" onClick={() => navigate(`/kaas/${cheese.id}/aankoop`)}>
            <Plus size={16} /> Aankoop
          </Button>
        }
      >
        {purchases.length === 0 ? (
          <p className="text-muted">Nog geen aankoop vastgelegd.</p>
        ) : (
          <div className="space-y-3">
            {purchases.map((p) => (
              <PurchaseCard key={p.id} p={p} shop={p.shopId ? shopById.get(p.shopId) : undefined} gouda={cheese.isGouda} onClick={() => navigate(`/aankoop/${p.id}`)} />
            ))}
          </div>
        )}
      </Section>

      <ShareCheeseCard cheese={cheese} />
      <CheeseInfo catalogId={cheese.catalogId} name={cheese.name} />

      <Section title="Foto's">
        <PhotoGallery cheeseId={cheese.id} />
      </Section>

      {cheese.notes && (
        <Section title="Notitie">
          <p className="whitespace-pre-line text-crust">{cheese.notes}</p>
        </Section>
      )}
      </div>
      </div>

      <SimilarCheeses base={{ ...cheese, id: cheese.catalogId }} />

      {sharing && <StinkertjeSheet cheese={cheese} rating={s.avgRating} onClose={() => setSharing(false)} />}
    </Page>
  );
}

function PurchaseCard({ p, shop, gouda, onClick }: { p: Purchase; shop?: Shop; gouda?: boolean; onClick: () => void }) {
  const stated = p.productionDate ? `gemaakt op ${formatDate(p.productionDate)}` : p.statedAge ? `opgegeven ${formatStatedAge(p.statedAge)}` : undefined;
  const details = [stated, p.pricePaid && `betaald ${formatEuro(p.pricePaid)}`, p.pricePerKg && `${formatEuro(p.pricePerKg)}/kg`, p.milkPeriod, p.kaasmerkCode && `batch ${p.kaasmerkCode}`].filter(Boolean).join(' · ');
  return (
    <Card className="p-4" onClick={onClick}>
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium text-crust">{shop?.name ?? 'Onbekende kaasboer'}</span>
        <span className="text-sm text-muted">{formatDate(p.date)}</span>
      </div>
      {details && <p className="mt-1 text-sm text-muted">{details}</p>}
      <div className="mt-2">
        <AgeBadge age={ageOn(p, today())} gouda={gouda} prefix="Nu " />
      </div>
    </Card>
  );
}

function TastingCard({ t, gouda, purchases, onClick }: { t: Tasting; gouda?: boolean; purchases: Purchase[]; onClick: () => void }) {
  const age = tastingAge(t, purchases);
  const extras = [t.texture, ...t.pairing, t.drink, t.company && `met ${t.company}`].filter(Boolean).join(' · ');
  return (
    <Card className="p-4" onClick={onClick}>
      <div className="flex items-center justify-between">
        <Stars value={t.rating} showNumber />
        <span className="flex items-center gap-2 text-sm text-muted">
          {t.shared && (
            <span className="inline-flex items-center gap-1" title="Gedeeld met iedereen">
              <Users size={14} aria-hidden /> gedeeld
            </span>
          )}
          {formatDate(t.date)}
        </span>
      </div>
      {age && (
        <div className="mt-2">
          <AgeBadge age={age} gouda={gouda} />
        </div>
      )}
      {t.tags.length > 0 && <p className="mt-2 text-[15px] text-crust">{t.tags.join(', ')}</p>}
      {extras && <p className="mt-1 text-sm text-muted">{extras}</p>}
      {t.notes && <p className="mt-2 text-[15px] italic text-crust">“{t.notes}”</p>}
    </Card>
  );
}

function countTags(tastings: Tasting[]): [string, number][] {
  const m = new Map<string, number>();
  for (const t of tastings) for (const tag of t.tags) m.set(tag, (m.get(tag) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function CheeseHeader({ cheese, origin, onAddHouse }: { cheese: Cheese; origin: string; onAddHouse: () => void }) {
  useAllMakers();
  const house = houseOf(cheese);
  const maker = makerOfCheese(cheese);
  const navigate = useNavigate();
  const image = useCheeseImage(cheese, true);
  return (
    <>
      <div className="flex gap-4 lg:flex-col lg:gap-5">
        <div className="relative shrink-0 lg:w-full">
          <Thumb key={image.src} name={cheese.name} style={cheese.style} src={image.src} large className="h-28 w-28 rounded-card text-[1.4rem] lg:aspect-[4/3] lg:h-auto lg:w-full lg:text-[2.4rem]" />
          {image.credit && <ImageCredit img={image.credit} />}
        </div>
        <div className="min-w-0 flex-1 pt-1 lg:pt-0">
          <h1 className="font-serif text-[28px] leading-tight text-crust lg:text-[40px] lg:tracking-[-0.02em]">{cheese.name}</h1>
          {house && maker ? (
            <button
              type="button"
              onClick={() => navigate(`/maker/${maker.id}`)}
              className="mt-1 inline-flex items-center gap-0.5 text-left text-[16px] font-medium text-crust underline decoration-line underline-offset-4 hover:decoration-crust lg:text-[18px]"
            >
              {house} <ChevronRight size={18} className="shrink-0 text-muted" />
            </button>
          ) : house ? (
            <p className="mt-1 text-[16px] font-medium text-crust lg:text-[18px]">{house}</p>
          ) : (
            <button type="button" onClick={onAddHouse} className="mt-1 text-[15px] text-wax underline-offset-4 hover:underline">
              + Huis toevoegen
            </button>
          )}
          {origin && <p className="text-[15px] text-muted">{origin}</p>}
        </div>
      </div>
    </>
  );
}

/** Dezelfde kaas per huis en kaasboer naast elkaar, zoals wijnen van verschillende domaines. */
function HouseComparison({ rows, current, onOpen }: { rows: HouseRow[]; current: string; onOpen: (cheeseId: string) => void }) {
  if (rows.length < 2) return null;
  const best = Math.max(...rows.map((r) => r.avg ?? 0));
  return (
    <Section title="Per huis en kaasboer">
      <Card className="divide-y divide-line">
        {rows.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => r.cheeseId !== current && onOpen(r.cheeseId)}
            className={`flex w-full items-center gap-3 px-4 py-3 text-left first:rounded-t-card last:rounded-b-card ${r.cheeseId === current ? 'cursor-default bg-curd-soft/50' : 'hover:bg-cream'}`}
            aria-current={r.cheeseId === current || undefined}
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-[16px] text-crust">
                {r.house ?? 'Huis onbekend'}
              </div>
              <div className="truncate text-[13px] text-muted">{r.shop ? `bij ${r.shop}` : 'kaasboer onbekend'}</div>
            </div>
            {r.avg !== undefined && (
              <div className="hidden w-20 shrink-0 min-[380px]:block sm:w-28">
                <div className="h-1.5 rounded-full bg-cream">
                  <div className="h-full rounded-full bg-wax" style={{ width: `${(r.avg / 5) * 100}%` }} />
                </div>
              </div>
            )}
            <div className="shrink-0 text-right">
              {r.avg !== undefined ? (
                <span className={`text-[20px] font-bold tracking-[-0.03em] ${r.avg === best ? 'text-wax' : 'text-crust'}`}>
                  {r.avg.toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                </span>
              ) : (
                <span className="whitespace-nowrap text-[13px] text-muted">nog proeven</span>
              )}
              {r.n > 1 && <div className="text-[12px] text-muted">{r.n}×</div>}
            </div>
          </button>
        ))}
      </Card>
    </Section>
  );
}
