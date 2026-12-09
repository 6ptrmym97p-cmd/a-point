import { ChevronRight, Search, Send, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { cachedFeed, fetchFeed, signIn, social, useAccount, useFollowing } from '../lib/social';
import { FEED_PAGE, PEOPLE_PAGE, type Feed, type Person, type Review } from '../lib/social/api';
import { cachedRecent, fetchRecent } from '../lib/social/ratings';
import { Button, Input } from '../ui/controls';
import { Card, EmptyState, Page, Section, Tabs } from '../ui/layout';
import { NoReviews, PersonRow, ReviewCard } from '../ui/Social';

type Tab = 'volgend' | 'iedereen' | 'alle';

/**
 * Proevers: het sociale hart van à point, met een eigen plek in de tabbalk.
 * Volgend: de nieuwste recensies van wie je volgt. Iedereen: de nieuwste recensies van alle proevers.
 * Proevers: iedereen die zichtbaar wil zijn, om te volgen. Zonder account kun je rondkijken; volgen en proosten vragen om inloggen.
 */
export default function Proevers() {
  const account = useAccount();
  const following = useFollowing();
  const [params, setParams] = useSearchParams();
  if (!social || account.status === 'uit')
    return (
      <Page title="Proevers">
        <EmptyState icon={<Users />} title="Delen staat uit" text="Deze versie van à point heeft geen gedeelde recensies." />
      </Page>
    );
  const me = account.status === 'lid' ? account.profile.userId : undefined;
  const asked = params.get('tab');
  const tab: Tab = asked === 'volgend' || asked === 'iedereen' || asked === 'alle' ? asked : me && following.size > 0 ? 'volgend' : 'iedereen';
  const show = (key: Tab) => setParams({ tab: key }, { replace: true });
  return (
    <Page title="Proevers">
      <Tabs
        tabs={[
          { key: 'volgend', label: me && following.size > 0 ? `Volgend (${following.size})` : 'Volgend' },
          { key: 'iedereen', label: 'Iedereen' },
          { key: 'alle', label: 'Proevers' },
        ]}
        value={tab}
        onChange={show}
      />
      {tab === 'alle' ? (
        <Everyone />
      ) : tab === 'iedereen' ? (
        <AllReviews onPeople={() => show('alle')} />
      ) : me ? (
        <Timeline me={me} onAll={() => show('alle')} />
      ) : (
        <>
          <Join />
          <Button variant="secondary" size="md" className="mt-4 w-full" onClick={() => show('iedereen')}>
            <Users size={18} /> Lees wat iedereen proeft
          </Button>
        </>
      )}
    </Page>
  );
}

/** De nieuwste recensies van alle proevers, verder bladeren met Meer laden. */
function AllReviews({ onPeople }: { onPeople: () => void }) {
  const account = useAccount();
  const me = account.status === 'lid' ? account.profile.userId : undefined;
  const [state, setState] = useState<{ reviews?: Review[]; error?: string; more?: boolean; done?: boolean }>(() => {
    const c = cachedRecent();
    return c ? { reviews: c, done: c.length < FEED_PAGE } : {};
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    fetchRecent().then(
      (reviews) => live && setState({ reviews, done: reviews.length < FEED_PAGE }),
      (err: Error) => live && setState((s) => ({ ...s, error: err.message })),
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  async function more() {
    const last = state.reviews?.at(-1);
    if (!last) return;
    setState((s) => ({ ...s, more: true }));
    try {
      const next = await fetchRecent(last.createdAt);
      setState((s) => ({
        ...s,
        more: false,
        done: next.length < FEED_PAGE,
        reviews: [...(s.reviews ?? []), ...next.filter((r) => !s.reviews?.some((x) => x.id === r.id))],
      }));
    } catch (err) {
      setState((s) => ({ ...s, more: false, error: (err as Error).message }));
    }
  }

  if (!state.reviews)
    return state.error ? (
      <p className="mt-6 text-[15px] text-muted">
        Laden lukt nu niet.{' '}
        <button type="button" className="font-medium text-crust underline underline-offset-4" onClick={() => setAttempt((a) => a + 1)}>
          Opnieuw
        </button>
      </p>
    ) : (
      <p className="mt-6 text-center text-muted">Laden…</p>
    );

  return (
    <>
      {account.status !== 'lid' && (
        <div className="mb-4">
          <Join />
        </div>
      )}
      {state.reviews.length === 0 ? (
        <>
          <NoReviews text="Nog niemand deelde een recensie. Proef een kaas en deel je notitie als eerste." />
          <Button variant="secondary" size="md" className="w-full" onClick={onPeople}>
            <Users size={18} /> Bekijk alle proevers
          </Button>
        </>
      ) : (
        <div className="space-y-3">
          {state.reviews.map((r) => (
            <ReviewCard key={r.id} r={r} withAuthor showCheese own={r.userId === me} canReport={!!me} />
          ))}
          {!state.done && (
            <Button variant="secondary" size="md" className="w-full" disabled={state.more} onClick={more}>
              {state.more ? 'Laden…' : 'Meer laden'}
            </Button>
          )}
        </div>
      )}
    </>
  );
}

/** Zonder account of naam: wat volgen je brengt, en de stap die nog nodig is. */
function Join() {
  const account = useAccount();
  return (
    <Card className="flex items-start gap-3 p-4">
      <Users className="mt-0.5 shrink-0 text-crust" />
      <div className="min-w-0 flex-1 text-[15px]">
        <div className="font-medium text-crust">Volg andere kaasliefhebbers</div>
        <p className="mt-0.5 text-muted">Dan zie je hun nieuwste recensies: wat ze proefden, hoe het smaakte en wat ze erbij dronken.</p>
        {account.status === 'naam-kiezen' ? (
          <Link to="/profiel" className="mt-2 inline-block font-medium text-crust underline underline-offset-4">
            Kies eerst een weergavenaam
          </Link>
        ) : account.status === 'gast' ? (
          <Button size="md" className="mt-3" onClick={() => signIn('#/proevers')}>
            Inloggen met Google
          </Button>
        ) : account.status === 'fout' ? (
          <p className="mt-2 font-medium text-wax">{account.error}</p>
        ) : null}
      </div>
    </Card>
  );
}

/** Alle proevers in de lijst, of zoeken op naam; per 50 verder bladeren. */
function Everyone() {
  const account = useAccount();
  const [query, setQuery] = useState('');
  const term = useDebounced(query.trim(), 300);
  const search = term.length >= 2 ? term : '';
  return (
    <>
      {account.status !== 'lid' && (
        <div className="mb-4">
          <Join />
        </div>
      )}
      <p className="mb-3 text-[15px] text-muted">
        Iedereen die à point gebruikt en zichtbaar wil zijn, de actiefste proevers eerst. Volg wie je aanspreekt: hun recensies verschijnen onder Volgend.
      </p>
      <SearchBox value={query} onChange={setQuery} />
      <div className="mt-4">
        <PagedPeople key={search} query={search} />
      </div>
      {account.status === 'lid' && account.profile.listed === false && (
        <p className="mt-4 text-sm text-muted">
          Jij staat zelf niet in deze lijst.{' '}
          <Link to="/account" className="underline underline-offset-4">
            Wijzigen
          </Link>
        </p>
      )}
      <Section title="Kaasvrienden">
        <Invite text="Ken je iemand die ook van kaas houdt? Stuur een uitnodiging, dan kunnen jullie elkaar volgen." />
      </Section>
    </>
  );
}

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative">
      <Search size={20} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Zoek proevers op naam"
        aria-label="Zoek proevers op naam"
        className="pl-11"
        type="search"
        enterKeyHint="search"
      />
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

const PREVIEW = 6;

/**
 * Onder de tijdlijn: een voorproefje van alle proevers, de actiefste eerst, zodat je meteen iemand kunt volgen.
 * Met `more` alleen wie je (bij het laden) nog niet volgde; wie je hier gaat volgen, blijft staan met de knop Volgend.
 */
function AllPeople({ more, onAll }: { more?: boolean; onAll: () => void }) {
  const state = usePeople('alle', () => social!.findReviewers());
  const people = more ? state.people?.filter((p) => !p.followedByMe) : state.people;
  if (more && !people?.length) return null;
  return (
    <Section title={more ? 'Meer proevers om te volgen' : 'Proevers om te volgen'}>
      {people?.length === 0 ? (
        <Invite text="Nog niemand anders in de lijst. Nodig andere kaasliefhebbers uit, dan kunnen jullie elkaar volgen." />
      ) : (
        <>
          <PeopleList error={state.error} people={people?.slice(0, PREVIEW)} empty="" />
          {!!people?.length && (
            <button
              type="button"
              onClick={onAll}
              className="mt-2 flex h-12 w-full items-center justify-between rounded-xl px-1 text-[15px] font-medium text-crust underline-offset-4 hover:underline"
            >
              Alle proevers bekijken <ChevronRight size={20} className="text-muted" />
            </button>
          )}
        </>
      )}
    </Section>
  );
}

/** Vrienden uitnodigen: met het deelmenu van de telefoon, of de link kopiëren. */
function Invite({ text }: { text?: string }) {
  const [copied, setCopied] = useState(false);
  async function invite() {
    const url = location.origin + location.pathname;
    const data = { title: 'à point', text: 'Ik houd mijn kazen bij in à point. Volg je me?', url };
    if (navigator.share) {
      await navigator.share(data).catch(() => undefined);
      return;
    }
    await navigator.clipboard?.writeText(`${data.text} ${url}`).then(() => setCopied(true), () => undefined);
  }
  return (
    <Card className="p-4">
      {text && <p className="mb-3 text-[15px] text-muted">{text}</p>}
      <Button variant="secondary" size="md" onClick={invite}>
        <Send size={18} /> {copied ? 'Link gekopieerd' : 'Nodig vrienden uit'}
      </Button>
    </Card>
  );
}

type Paged = { people?: Person[]; error?: string; busy?: boolean; done?: boolean };

function PagedPeople({ query }: { query: string }) {
  const [state, setState] = useState<Paged>({});
  useEffect(() => {
    let live = true;
    social!.findReviewers(query).then(
      (people) => live && setState({ people, done: people.length < PEOPLE_PAGE }),
      (err: Error) => live && setState({ error: err.message }),
    );
    return () => {
      live = false;
    };
  }, [query]);

  async function more() {
    const offset = state.people?.length ?? 0;
    setState((s) => ({ ...s, busy: true }));
    try {
      const next = await social!.findReviewers(query, offset);
      setState((s) => ({
        people: [...(s.people ?? []), ...next.filter((p) => !s.people?.some((x) => x.userId === p.userId))],
        done: next.length < PEOPLE_PAGE,
      }));
    } catch (err) {
      setState((s) => ({ ...s, busy: false, error: (err as Error).message }));
    }
  }

  return (
    <>
      <PeopleList
        people={state.people}
        error={state.people ? undefined : state.error}
        empty={query ? `Niemand gevonden met “${query}”.` : 'Nog niemand anders in de lijst. Nodig andere kaasliefhebbers uit!'}
      />
      {state.people && !state.done && (
        <Button variant="secondary" size="md" className="mt-3 w-full" disabled={state.busy} onClick={more}>
          {state.busy ? 'Laden…' : 'Meer proevers'}
        </Button>
      )}
      {state.people && state.error && <p className="mt-3 text-[15px] text-muted">Verder laden lukt nu niet. {state.error}</p>}
    </>
  );
}

type Loaded = { data?: Feed; fetchedAt?: number; error?: string; more?: boolean; done?: boolean };

/** Recensies van wie je volgt: eerst de bewaarde kopie (ook offline), dan vers; verder bladeren met Meer laden. */
function Timeline({ me, onAll }: { me: string; onAll: () => void }) {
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
        <EmptyState icon={<Users />} title="Je volgt nog niemand" text="Volg proevers, dan zie je hier hun nieuwste recensies. Kies hieronder iemand, of bekijk alle proevers." />
        <AllPeople onAll={onAll} />
      </>
    );

  return (
    <>
      <div className="flex items-center justify-between gap-3 text-sm text-muted">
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
          <AllPeople more onAll={onAll} />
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
      {data.following < 5 && data.reviews.length > 0 && <AllPeople more onAll={onAll} />}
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
        ? 'Je volgt nog niemand.'
        : 'Volgt nog niemand.';

  return (
    <Page back title={title}>
      {state?.name && <p className="-mt-1 mb-4 text-[15px] text-muted">{own ? 'Jij' : state.name}</p>}
      <PeopleList {...people} empty={empty} />
      {own && kind === 'volgend' && (
        <Button variant="secondary" size="md" className="mt-4 w-full" onClick={() => navigate('/proevers?tab=alle')}>
          <Users size={18} /> Alle proevers
        </Button>
      )}
    </Page>
  );
}
