import { Search, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { cachedFeed, fetchFeed, signIn, social, useAccount, useFollowing } from '../lib/social';
import { FEED_PAGE, type Feed, type Person } from '../lib/social/api';
import { Button, Input } from '../ui/controls';
import { Card, EmptyState, Page, Section } from '../ui/layout';
import { NoReviews, PersonRow, ReviewCard } from '../ui/Social';

/**
 * De tab Volgend op de kaasplank: de nieuwste recensies van wie je volgt, en proevers zoeken om te volgen.
 * Zonder account kun je wel rondkijken; volgen vraagt om inloggen.
 */
export default function FollowingTab() {
  const account = useAccount();
  const [query, setQuery] = useState('');
  const term = useDebounced(query.trim(), 300);

  if (account.status === 'uit') return null;
  return (
    <div className="lg:max-w-3xl">
      <div className="relative">
        <Search size={20} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Zoek proevers op naam"
          aria-label="Zoek proevers op naam"
          className="pl-11"
          type="search"
        />
      </div>
      {term.length >= 2 ? (
        <SearchResults term={term} />
      ) : account.status === 'lid' ? (
        <Timeline me={account.profile.userId} />
      ) : (
        <>
          <Card className="mt-4 flex items-start gap-3 p-4">
            <Users className="mt-0.5 shrink-0 text-crust" />
            <div className="min-w-0 flex-1 text-[15px]">
              <div className="font-medium text-crust">Volg andere kaasliefhebbers</div>
              <p className="mt-0.5 text-muted">
                Dan zie je hier hun nieuwste recensies: wat ze proefden, hoe het smaakte en wat ze erbij dronken.
              </p>
              {account.status === 'naam-kiezen' ? (
                <Link to="/account" className="mt-2 inline-block font-medium text-crust underline underline-offset-4">
                  Kies eerst een weergavenaam
                </Link>
              ) : account.status === 'gast' ? (
                <Button size="md" className="mt-3" onClick={() => signIn()}>
                  Inloggen met Google
                </Button>
              ) : account.status === 'fout' ? (
                <p className="mt-2 font-medium text-wax">{account.error}</p>
              ) : null}
            </div>
          </Card>
          <Suggestions />
        </>
      )}
    </div>
  );
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Een lijst proevers ophalen (zoeken, suggesties, volgers), met laden en fouten. */
function usePeople(key: string, load: () => Promise<Person[]>): { people?: Person[]; error?: string } {
  const [state, setState] = useState<{ key: string; people?: Person[]; error?: string }>();
  useEffect(() => {
    let live = true;
    load().then(
      (people) => live && setState({ key, people }),
      (err: Error) => live && setState({ key, error: err.message }),
    );
    return () => {
      live = false;
    };
    // `load` hoort bij `key`; alleen een nieuwe key laadt opnieuw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state?.key === key ? state : {};
}

function PeopleList({ people, error, empty }: { people?: Person[]; error?: string; empty: string }) {
  if (error) return <p className="text-[15px] text-muted">Proevers laden lukt nu niet. {error}</p>;
  if (!people) return <p className="text-[15px] text-muted">Laden…</p>;
  if (people.length === 0) return <p className="text-[15px] text-muted">{empty}</p>;
  return (
    <Card className="divide-y divide-line">
      {people.map((p) => (
        <PersonRow key={p.userId} p={p} />
      ))}
    </Card>
  );
}

function SearchResults({ term }: { term: string }) {
  const state = usePeople(`zoek:${term}`, () => social!.findReviewers(term));
  return (
    <Section title="Proevers">
      <PeopleList {...state} empty={`Niemand gevonden met “${term}”.`} />
    </Section>
  );
}

/**
 * Wie het meest deelde: om mee te beginnen. Met `more` onder de tijdlijn: alleen wie je (bij het laden) nog niet
 * volgde. Wie je hier gaat volgen, blijft staan met de knop Volgend.
 */
function Suggestions({ more }: { more?: boolean }) {
  const state = usePeople('actief', () => social!.findReviewers());
  const people = more ? state.people?.filter((p) => !p.followedByMe) : state.people;
  if (more && !people?.length) return null;
  return (
    <Section title={more ? 'Meer proevers om te volgen' : 'Actieve proevers'}>
      <PeopleList
        error={state.error}
        people={people}
        empty="Nog niemand deelde een recensie. Wees de eerste: zet bij een proefmoment “Deel met iedereen” aan."
      />
    </Section>
  );
}

type Loaded = { data?: Feed; fetchedAt?: number; error?: string; more?: boolean; done?: boolean };

/** Recensies van wie je volgt: eerst de bewaarde kopie (ook offline), dan vers; verder bladeren met Meer laden. */
function Timeline({ me }: { me: string }) {
  const following = useFollowing();
  // Volg je iemand vanuit de suggesties hieronder, dan laadt de tijdlijn opnieuw.
  const key = useMemo(() => [...following].sort().join(','), [following]);
  const [state, setState] = useState<Loaded>(() => {
    const c = cachedFeed();
    return c ? { data: c.data, fetchedAt: c.fetchedAt, done: c.data.reviews.length < FEED_PAGE } : {};
  });

  useEffect(() => {
    let live = true;
    fetchFeed().then(
      (data) => live && setState({ data, done: data.reviews.length < FEED_PAGE }),
      (err: Error) => live && setState((s) => ({ ...s, error: err.message })),
    );
    return () => {
      live = false;
    };
  }, [key]);

  async function more() {
    const last = state.data?.reviews.at(-1);
    if (!last) return;
    setState((s) => ({ ...s, more: true }));
    try {
      const next = await fetchFeed(last.createdAt);
      setState((s) => ({
        ...s,
        more: false,
        done: next.reviews.length < FEED_PAGE,
        data: s.data && { ...s.data, reviews: [...s.data.reviews, ...next.reviews.filter((r) => !s.data!.reviews.some((x) => x.id === r.id))] },
      }));
    } catch (err) {
      setState((s) => ({ ...s, more: false, error: (err as Error).message }));
    }
  }

  const { data } = state;
  if (!data)
    return state.error ? (
      <p className="mt-6 text-[15px] text-muted">
        Laden lukt nu niet.{' '}
        <button type="button" className="font-medium text-crust underline underline-offset-4" onClick={() => setState({})}>
          Opnieuw
        </button>
      </p>
    ) : (
      <p className="mt-6 text-center text-muted">Laden…</p>
    );

  if (data.following === 0)
    return (
      <>
        <EmptyState icon={<Users />} title="Je volgt nog niemand" text="Volg proevers, dan zie je hier hun nieuwste recensies. Zoek op naam of kies hieronder." />
        <Suggestions />
      </>
    );

  return (
    <>
      <div className="mt-4 flex items-center justify-between gap-3 text-sm text-muted">
        <Link to={`/proever/${me}/volgend`} className="font-medium text-crust underline underline-offset-4">
          Je volgt {data.following === 1 ? '1 proever' : `${data.following} proevers`}
        </Link>
        {state.error && state.fetchedAt && (
          <span>Zonder verbinding: zoals op {new Date(state.fetchedAt).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
        )}
      </div>
      {data.reviews.length === 0 ? (
        <>
          <NoReviews text="Wie je volgt, deelde nog niets. Zodra dat gebeurt, staat het hier." />
          <Suggestions />
        </>
      ) : (
        <div className="mt-3 space-y-3">
          {data.reviews.map((r) => (
            <ReviewCard key={r.id} r={r} withAuthor showCheese canReport />
          ))}
          {!state.done && (
            <Button variant="secondary" size="md" className="w-full" disabled={state.more} onClick={more}>
              {state.more ? 'Laden…' : 'Meer laden'}
            </Button>
          )}
        </div>
      )}
      {data.following < 5 && data.reviews.length > 0 && <Suggestions more />}
    </>
  );
}

/** Volgers van een proever, of wie die volgt. */
export function FollowList() {
  const { id = '', kind } = useParams();
  const { state } = useLocation() as { state?: { name?: string } };
  const navigate = useNavigate();
  const account = useAccount();
  const valid = kind === 'volgers' || kind === 'volgend';
  const people = usePeople(`${kind}:${id}`, () => (valid && social ? social.followList(id, kind) : Promise.resolve([])));
  const own = account.status === 'lid' && account.profile.userId === id;

  if (!valid || !social)
    return (
      <Page back title="Proever">
        <EmptyState icon={<Users />} title="Niet gevonden" text="Deze pagina bestaat niet." />
      </Page>
    );

  const title = kind === 'volgers' ? 'Volgers' : own ? 'Je volgt' : 'Volgt';
  const empty =
    kind === 'volgers'
      ? own
        ? 'Nog niemand volgt je. Deel je proefmomenten, dan vinden anderen je vanzelf.'
        : 'Nog geen volgers.'
      : own
        ? 'Je volgt nog niemand. Zoek proevers in de tab Volgend van de kaasplank.'
        : 'Volgt nog niemand.';

  return (
    <Page back title={title}>
      {state?.name && <p className="-mt-1 mb-4 text-[15px] text-muted">{own ? 'Jij' : state.name}</p>}
      <PeopleList {...people} empty={empty} />
      {own && kind === 'volgend' && (
        <Button variant="secondary" size="md" className="mt-4 w-full" onClick={() => navigate('/?tab=volgend')}>
          <Search size={18} /> Proevers zoeken
        </Button>
      )}
    </Page>
  );
}
