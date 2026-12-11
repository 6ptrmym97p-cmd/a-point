import { MessageSquareText, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { locale, t } from '../i18n';
import { social, useAccount, useFollowing } from '../lib/social';
import type { Reviewer as ReviewerData } from '../lib/social/api';
import { Button } from '../ui/controls';
import { EmptyState, Page, Section } from '../ui/layout';
import { Avatar, FollowButton, NoReviews, ReviewCard } from '../ui/Social';

/** Een proever: wie het is, hoeveel die deelde en wat die proefde (en dronk). */
export default function Reviewer() {
  const { id } = useParams();
  const [name, setName] = useState<string>();
  if (!social || !id) return <NotFound />;
  return (
    <Page back title={name ?? t('Proever')}>
      <ReviewerView id={id} onLoad={setName} />
    </Page>
  );
}

function NotFound() {
  return (
    <Page back title={t('Proever')}>
      <EmptyState icon={<MessageSquareText />} title={t('Niet gevonden')} />
    </Page>
  );
}

/** Kop, volgers en gedeelde recensies van een proever; ook je eigen profiel gebruikt dit. */
export function ReviewerView({ id, onLoad, own: ownPage }: { id: string; onLoad?: (name: string) => void; own?: boolean }) {
  const account = useAccount();
  const navigate = useNavigate();
  const following = useFollowing();
  const [state, setState] = useState<{ id: string; data?: ReviewerData | null; error?: string }>();

  useEffect(() => {
    if (!social) return;
    let live = true;
    social.reviewer(id).then(
      (data) => {
        if (!live) return;
        setState({ id, data });
        if (data) onLoad?.(data.name);
      },
      (err: Error) => live && setState({ id, error: err.message }),
    );
    return () => {
      live = false;
    };
  }, [id, onLoad]);

  const current = state?.id === id ? state : undefined;
  const data = current?.data;
  const own = account.status === 'lid' && account.profile.userId === id;
  // Volgers zoals de server ze telde, bijgewerkt met je eigen knop sinds het ophalen.
  const followers =
    data?.followers === undefined ? undefined : Math.max(0, data.followers + (following.has(data.userId) ? 1 : 0) - (data.followedByMe ? 1 : 0));

  if (current?.data === null)
    return <EmptyState icon={<MessageSquareText />} title={t('Niet gevonden')} />;

  return (
    <>
      {!current && <p className="mt-6 text-center text-muted">{t('Laden…')}</p>}
      {current?.error && <p className="mt-6 text-[15px] font-medium text-wax">{current.error}</p>}
      {data && (
        <>
          <div className="mt-2 flex items-center gap-4">
            <Avatar name={data.name} large />
            <div className="min-w-0 flex-1">
              <div className="truncate font-serif text-[26px] leading-tight text-crust lg:text-[32px]">{data.name}</div>
              <div className="text-[15px] text-muted">{t('Proever sinds {datum}', { datum: new Date(data.since).toLocaleDateString(locale, { month: 'long', year: 'numeric' }) })}</div>
              {own && !ownPage && (
                <Link to="/profiel" className="text-[15px] font-medium text-crust underline underline-offset-4">
                  {t('Dit ben jij')}
                </Link>
              )}
            </div>
          </div>
          <div className="mt-5 grid grid-cols-3 divide-x divide-line rounded-card bg-paper py-3 text-center lg:max-w-md">
            <Stat n={data.count} label={data.count === 1 ? t('recensie') : t('recensies')} />
            {followers !== undefined ? (
              <>
                <Link to={`/proever/${data.userId}/volgers`} state={{ name: data.name }} className="hover:underline">
                  <Stat n={followers} label={followers === 1 ? t('volger') : t('volgers')} />
                </Link>
                <Link to={`/proever/${data.userId}/volgend`} state={{ name: data.name }} className="hover:underline">
                  <Stat n={data.following ?? 0} label={t('volgt')} />
                </Link>
              </>
            ) : (
              <span />
            )}
          </div>
          {!own && followers !== undefined && (
            <div className="mt-3 lg:max-w-md [&>button]:w-full">
              <FollowButton userId={data.userId} name={data.name} />
            </div>
          )}
          <Section title={own ? t('Gedeeld') : t('Geproefd')}>
            {data.reviews.length === 0 ? (
              own ? (
                <NoReviews
                  text={t('Wat je deelt, staat hier.')}
                  action={
                    <Button variant="secondary" size="md" onClick={() => navigate('/nieuw')}>
                      <Plus size={18} /> {t('Nieuwe proefnotitie')}
                    </Button>
                  }
                />
              ) : (
                <NoReviews text={t('Nog niets gedeeld.')} />
              )
            ) : (
              <div className="[&>article+article]:border-t [&>article+article]:border-line">
                {data.reviews.map((r) => (
                  <ReviewCard key={r.id} r={r} own={own} canReport={account.status === 'lid'} showCheese />
                ))}
              </div>
            )}
          </Section>
        </>
      )}
    </>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <span className="block px-2">
      <span className="block text-[22px] leading-tight font-bold text-crust tabular-nums">{n.toLocaleString(locale)}</span>{' '}
      <span className="block text-[13px] text-muted">{label}</span>
    </span>
  );
}
