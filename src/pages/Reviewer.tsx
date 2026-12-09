import { MessageSquareText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { social, useAccount, useFollowing } from '../lib/social';
import type { Reviewer as ReviewerData } from '../lib/social/api';
import { EmptyState, Page, Section } from '../ui/layout';
import { reviewCount } from '../lib/format';
import { Avatar, FollowButton, NoReviews, ReviewCard } from '../ui/Social';

/** Een proever: wie het is, hoeveel die deelde en wat die proefde (en dronk). */
export default function Reviewer() {
  const { id } = useParams();
  const account = useAccount();
  const following = useFollowing();
  const [state, setState] = useState<{ id: string; data?: ReviewerData | null; error?: string }>();

  useEffect(() => {
    if (!social || !id) return;
    let live = true;
    social.reviewer(id).then(
      (data) => live && setState({ id, data }),
      (err: Error) => live && setState({ id, error: err.message }),
    );
    return () => {
      live = false;
    };
  }, [id]);

  const current = state?.id === id ? state : undefined;
  const data = current?.data;
  const own = account.status === 'lid' && account.profile.userId === id;
  // Volgers zoals de server ze telde, bijgewerkt met je eigen knop sinds het ophalen.
  const followers =
    data?.followers === undefined ? undefined : Math.max(0, data.followers + (following.has(data.userId) ? 1 : 0) - (data.followedByMe ? 1 : 0));

  if (!social || current?.data === null)
    return (
      <Page back title="Proever">
        <EmptyState icon={<MessageSquareText />} title="Niet gevonden" text="Deze proever bestaat niet (meer)." />
      </Page>
    );

  return (
    <Page back title={data?.name ?? 'Proever'}>
      {!current && <p className="mt-6 text-center text-muted">Laden…</p>}
      {current?.error && <p className="mt-6 text-[15px] font-medium text-wax">{current.error}</p>}
      {data && (
        <>
          <div className="mt-2 flex items-center gap-4">
            <Avatar name={data.name} large />
            <div className="min-w-0 flex-1">
              <div className="truncate font-serif text-[26px] leading-tight text-crust">{data.name}</div>
              <div className="text-[15px] text-muted">
                {reviewCount(data.count)} · sinds {new Date(data.since).toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' })}
              </div>
              {own && (
                <Link to="/account" className="text-[15px] font-medium text-crust underline underline-offset-4">
                  Dit ben jij · account
                </Link>
              )}
            </div>
          </div>
          {followers !== undefined && (
            <div className="mt-4 flex items-center gap-4">
              <div className="flex min-w-0 flex-1 gap-5 text-[15px]">
                <Link to={`/proever/${data.userId}/volgers`} state={{ name: data.name }} className="text-crust hover:underline">
                  <span className="font-semibold">{followers.toLocaleString('nl-NL')}</span> {followers === 1 ? 'volger' : 'volgers'}
                </Link>
                <Link to={`/proever/${data.userId}/volgend`} state={{ name: data.name }} className="text-crust hover:underline">
                  volgt <span className="font-semibold">{(data.following ?? 0).toLocaleString('nl-NL')}</span>
                </Link>
              </div>
              <FollowButton userId={data.userId} name={data.name} />
            </div>
          )}
          <Section title="Geproefd">
            {data.reviews.length === 0 ? (
              <NoReviews text={own ? 'Je deelde nog niets. Zet bij een proefmoment “Deel met iedereen” aan.' : 'Nog niets gedeeld.'} />
            ) : (
              <div className="space-y-3">
                {data.reviews.map((r) => (
                  <ReviewCard key={r.id} r={r} own={own} canReport={account.status === 'lid'} showCheese />
                ))}
              </div>
            )}
          </Section>
        </>
      )}
    </Page>
  );
}
