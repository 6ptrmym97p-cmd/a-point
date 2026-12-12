import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, UsersRound, Wine } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { CatalogEntry } from '../db/types';
import { loadCatalog } from '../lib/catalog';
import { t } from '../i18n';
import { formatDate } from '../lib/format';
import { useGrapje } from '../lib/grapje';
import { useAccount } from '../lib/social';
import type { Review } from '../lib/social/api';
import { cachedRecent, fetchRecent, rankByRating, useCheeseRatings, type Rating } from '../lib/social/ratings';
import { CatalogTile } from './CatalogTile';
import { Button } from './controls';
import { Avatar } from './Social';
import { Stars } from './Stars';

/**
 * Bovenaan Ontdekken, zoals bij Vivino: wat proevers net proefden en welke kazen zij het hoogst waarderen.
 * Zolang er nog weinig gedeeld is, een uitnodiging om mee te doen.
 */
export default function Highlights() {
  const [recent, setRecent] = useState<Review[] | undefined>(cachedRecent);
  const vers = useGrapje('nieuweRecensies');
  const ratings = useCheeseRatings();
  const catalog = useLiveQuery(() => loadCatalog(), []);

  useEffect(() => {
    let live = true;
    fetchRecent().then(
      (r) => live && setRecent(r),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);

  const byId = useMemo(() => new Map((catalog ?? []).map((e) => [e.id, e])), [catalog]);
  const top = useMemo(() => (ratings ? rankByRating(ratings).filter((x) => byId.has(x.key)).slice(0, 12) : []), [ratings, byId]);
  const popular = useMemo(
    () =>
      ratings
        ? [...ratings.entries()]
            .filter(([k, r]) => r.recent >= 2 && byId.has(k))
            .sort((a, b) => b[1].recent - a[1].recent || b[1].average - a[1].average)
            .slice(0, 12)
        : [],
    [ratings, byId],
  );

  if (recent === undefined && !ratings) return null;
  if (!recent?.length) return <Invite />;
  return (
    <div className="mb-10 space-y-10">
      <Row title={t('Net geproefd')} sub={vers} action={<MoreLink to="/proevers?tab=iedereen">{t('Alle recensies')}</MoreLink>}>
        {recent.slice(0, 12).map((r) => (
          <RecentCard key={r.id} r={r} />
        ))}
      </Row>
      {top.length >= 3 && (
        <Row title={t('Best beoordeeld')}>
          {top.map(({ key, rating }) => (
            <RatedTile key={key} e={byId.get(key)!} rating={rating} />
          ))}
        </Row>
      )}
      {popular.length >= 3 && (
        <Row title={t('Populair deze maand')}>
          {popular.map(([key, rating]) => (
            <RatedTile key={key} e={byId.get(key)!} rating={rating} />
          ))}
        </Row>
      )}
    </div>
  );
}

function Row({ title, sub, action, children }: { title: string; sub?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-serif text-[22px] leading-tight text-crust lg:text-[26px]">{title}</h2>
          {sub && <p className="mt-0.5 text-[15px] text-muted">{sub}</p>}
        </div>
        {action}
      </div>
      <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 lg:-mx-8 lg:scroll-px-8 lg:px-8">{children}</div>
    </section>
  );
}

function MoreLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex shrink-0 items-center gap-0.5 text-[15px] font-semibold text-crust hover:underline">
      {children} <ChevronRight size={16} />
    </Link>
  );
}

/** Een recensie in het kort: wie, welke kaas, sterren en een stukje van de notitie. */
function RecentCard({ r }: { r: Review }) {
  const navigate = useNavigate();
  return (
    <article className="flex w-[17.5rem] shrink-0 snap-start flex-col rounded-card bg-paper p-4 lg:w-80">
      <button type="button" onClick={() => navigate(`/proever/${r.userId}`)} className="flex min-w-0 items-center gap-2.5 text-left">
        <Avatar name={r.author} />
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold text-crust">{r.author}</span>
          <span className="block text-[13px] text-muted">{formatDate(r.tastedOn)}</span>
        </span>
      </button>
      <button type="button" onClick={() => navigate(`/catalogus/${encodeURIComponent(r.cheeseKey)}`)} className="mt-3 flex min-w-0 flex-1 flex-col text-left">
        <span className="line-clamp-1 text-[17px] font-semibold text-crust">{r.cheeseName}</span>
        <span className="mt-1">
          <Stars value={r.rating} size={16} showNumber />
        </span>
        {r.notes && <span className="mt-2 line-clamp-3 text-[15px] text-crust">{r.notes}</span>}
        {r.drink && (
          <span className="mt-2 flex min-w-0 items-center gap-1.5 text-[14px] text-muted">
            <Wine size={15} className="shrink-0 text-wax" aria-hidden />
            <span className="truncate">{r.drink}</span>
          </span>
        )}
      </button>
    </article>
  );
}

function RatedTile({ e, rating }: { e: CatalogEntry; rating: Rating }) {
  const navigate = useNavigate();
  return (
    <div className="w-32 shrink-0 snap-start lg:w-40">
      <CatalogTile e={e} onBoard={false} wished={false} rating={rating} onClick={() => navigate(`/catalogus/${encodeURIComponent(e.id)}`)} />
    </div>
  );
}

/** Nog (bijna) niets gedeeld: vertel wat er kan en nodig uit. */
function Invite() {
  const navigate = useNavigate();
  const account = useAccount();
  return (
    <section className="mb-10 flex flex-col gap-4 rounded-card bg-crust p-5 text-white sm:flex-row sm:items-center lg:p-7">
      <UsersRound size={34} className="shrink-0 text-curd" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 className="font-serif text-[22px] leading-tight lg:text-[26px]">{t('Proef samen met andere kaasliefhebbers')}</h2>
        <p className="mt-1 text-[15px] text-white/80">{t('Lees recensies, volg proevers en deel wat je proeft.')}</p>
      </div>
      <Button variant="secondary" className="shrink-0" onClick={() => navigate(account.status === 'gast' ? '/profiel' : '/proevers')}>
        {account.status === 'gast' ? t('Doe mee') : t('Naar proevers')}
      </Button>
    </section>
  );
}
