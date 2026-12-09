import { Check, Flag, MessageSquareText, ThumbsUp, UserPlus, Users, Wine } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Cheese } from '../db/types';
import { formatAge } from '../lib/age';
import { followerCount, formatDate, formatRating, reviewCount } from '../lib/format';
import { cachedReviews, fetchReviews, onReviewsChanged, setFollow, social, socialEnabled, useAccount, useFollowing } from '../lib/social';
import type { CheeseReviews, Person, Review } from '../lib/social/api';
import { useCheer, toggleCheer } from '../lib/social/ratings';
import { cheeseKeyOf } from '../lib/social/review';
import { tasteSummary } from '../lib/social/taste';
import { useRequireMember } from './member';
import { Button } from './controls';
import { Card, Pill, Section } from './layout';
import { Stars } from './Stars';

/** Aan/uit-schakelaar met een label elders op de pagina. */
export function Switch({
  checked,
  onChange,
  labelledBy,
  describedBy,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  labelledBy: string;
  describedBy?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-8 w-14 shrink-0 rounded-full transition disabled:opacity-60 ${checked ? 'bg-herb' : 'bg-line'}`}
    >
      <span className={`absolute top-1 left-1 h-6 w-6 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : ''}`} />
    </button>
  );
}

/** Een rondje met de eerste letter van de weergavenaam. */
export function Avatar({ name, large }: { name: string; large?: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-curd-soft font-semibold text-crust ${large ? 'h-16 w-16 text-[26px]' : 'h-9 w-9 text-[15px]'}`}
    >
      {[...name.trim()][0]?.toUpperCase() ?? '?'}
    </span>
  );
}


/** In het proefformulier: delen met iedereen, of uitleg waarom (nog) niet. */
export function ShareCard({ cheese, value, onChange }: { cheese?: Cheese; value: boolean; onChange: (v: boolean) => void }) {
  const account = useAccount();
  if (account.status === 'uit' || account.status === 'bezig' || !cheese) return null;
  const key = cheeseKeyOf(cheese);
  if (account.status !== 'lid')
    return (
      <Card className="flex items-start gap-3 p-4">
        <Users className="mt-0.5 shrink-0 text-crust" />
        <div className="text-[15px]">
          <div className="font-medium text-crust">Delen met andere kaasliefhebbers?</div>
          <p className="mt-0.5 text-muted">
            {account.status === 'naam-kiezen' ? 'Kies eerst een weergavenaam onder Profiel' : 'Log in met Google'}. Daarna kun je deze
            proefnotitie hier alsnog delen.
          </p>
        </div>
      </Card>
    );
  if (!key)
    return (
      <p className="flex items-start gap-2 text-[15px] text-muted">
        <Users size={18} className="mt-0.5 shrink-0" /> Deze kaas staat niet in de catalogus, dus delen kan nog niet. Zet hem er eerst in via de
        kaaspagina.
      </p>
    );
  return (
    <Card className="p-4">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <div id="delen-label" className="font-medium text-crust">
            Deel met iedereen
          </div>
          <p id="delen-uitleg" className="mt-0.5 text-[15px] text-muted">
            Als <span className="font-medium text-crust">{account.profile.name}</span> op de pagina van {cheese.name}: je sterren, smaak, notities en
            wat je erbij dronk. Met wie je at en waar je kocht blijven privé.
          </p>
        </div>
        <Switch checked={value} onChange={onChange} labelledBy="delen-label" describedBy="delen-uitleg" />
      </div>
    </Card>
  );
}

type Loaded = { key: string; data?: CheeseReviews; fetchedAt?: number; error?: string; loading: boolean };

/** Recensies van een kaas: eerst de bewaarde kopie (ook offline), dan vers van de server. */
function useCheeseReviews(key?: string): [Loaded | undefined, () => void] {
  const [state, setState] = useState<Loaded>();
  const [version, setVersion] = useState(0);
  useEffect(() => onReviewsChanged((k) => k === key && setVersion((v) => v + 1)), [key]);
  useEffect(() => {
    if (!key || !socialEnabled) return;
    let live = true;
    cachedReviews(key).then((c) => {
      if (live && c) setState((s) => (s?.key === key && s.data ? s : { key, data: c.data, fetchedAt: c.fetchedAt, loading: true }));
    });
    fetchReviews(key).then(
      (data) => live && setState({ key, data, fetchedAt: Date.now(), loading: false }),
      (err: Error) =>
        live && setState((s) => ({ key, data: s?.key === key ? s.data : undefined, fetchedAt: s?.key === key ? s.fetchedAt : undefined, error: err.message, loading: false })),
    );
    return () => {
      live = false;
    };
  }, [key, version]);
  return [state?.key === key ? state : undefined, () => setVersion((v) => v + 1)];
}

const SHOWN = 3;

/** Op de kaaspagina: wat anderen ervan vinden. Alleen als delen aanstaat en de kaas in de catalogus staat. */
export function CommunityReviews({ cheeseKey }: { cheeseKey?: string }) {
  const account = useAccount();
  const [state, reload] = useCheeseReviews(cheeseKey);
  const [all, setAll] = useState(false);
  if (!socialEnabled || !cheeseKey) return null;
  const me = account.status === 'lid' ? account.profile.userId : undefined;
  const data = state?.data;

  return (
    <Section title="Recensies">
      {!state ? (
        <p className="text-[15px] text-muted">Recensies laden…</p>
      ) : !data ? (
        <div className="text-[15px] text-muted">
          Recensies laden lukt nu niet.{' '}
          <button type="button" className="font-medium text-crust underline underline-offset-4" onClick={reload}>
            Opnieuw
          </button>
        </div>
      ) : data.count === 0 ? (
        <p className="text-[15px] text-muted">
          Nog niemand deelde een recensie van deze kaas. Proef hem en deel je notities als eerste
          {account.status === 'gast' && (
            <>
              {' '}
              (<Link to={`/inloggen?terug=${encodeURIComponent(`/catalogus/${cheeseKey}`)}`} className="font-medium text-crust underline underline-offset-4">log in met Google</Link>)
            </>
          )}
          .
        </p>
      ) : (
        <>
          <Summary data={data} />
          <TasteNotes reviews={data.reviews} />
          <div className="mt-4 space-y-3">
            {(all ? data.reviews : data.reviews.slice(0, SHOWN)).map((r) => (
              <ReviewCard key={r.id} r={r} own={r.userId === me} canReport={account.status === 'lid'} />
            ))}
          </div>
          {!all && data.reviews.length > SHOWN && (
            <Button variant="secondary" size="md" className="mt-3 w-full" onClick={() => setAll(true)}>
              Alle {reviewCount(data.count)}
            </Button>
          )}
        </>
      )}
      {data && state?.error && state.fetchedAt && (
        <p className="mt-3 text-[13px] text-muted">
          Zonder verbinding: zoals op {new Date(state.fetchedAt).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.
        </p>
      )}
    </Section>
  );
}

/** Gemiddelde, aantal en de verdeling over 5 tot 1 sterren. */
function Summary({ data }: { data: CheeseReviews }) {
  const max = Math.max(1, ...data.distribution);
  return (
    <div className="flex items-center gap-5 rounded-card bg-paper p-4">
      <div className="text-center">
        <div className="text-[40px] leading-none font-bold tracking-[-0.03em] text-crust">{data.average !== null ? formatRating(data.average) : '–'}</div>
        <div className="mt-1.5">
          <Stars value={data.average ?? 0} size={16} />
        </div>
        <div className="mt-1 text-[13px] text-muted">{reviewCount(data.count)}</div>
      </div>
      <div className="min-w-0 flex-1 space-y-1" aria-label="Verdeling van de sterren">
        {[5, 4, 3, 2, 1].map((s) => {
          const n = data.distribution[s - 1] ?? 0;
          return (
            <div key={s} className="flex items-center gap-2 text-[13px] text-muted" title={`${s} sterren: ${n}`}>
              <span className="w-3 text-right tabular-nums">{s}</span>
              <div className="h-2 flex-1 rounded-full bg-white">
                <div className="h-full rounded-full bg-wax" style={{ width: `${(n / max) * 100}%` }} />
              </div>
              <span className="w-6 tabular-nums">{n}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Wat proevers samen proeven: de smaaknoten, gerechten en drankjes die het vaakst terugkomen (zoals bij Vivino).
 * Pas vanaf twee recensies; bij één staat hetzelfde al in die recensie.
 */
function TasteNotes({ reviews }: { reviews: Review[] }) {
  const s = useMemo(() => tasteSummary(reviews), [reviews]);
  if (reviews.length < 2) return null;
  if (!s.tags.length && !s.pairing.length && !s.drink.length) return null;
  return (
    <div role="group" className="mt-4 space-y-2.5" aria-label="Wat proevers proeven">
      {s.tags.length > 0 && (
        <div>
          <h3 className="text-[14px] font-semibold text-crust">Proevers proeven</h3>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {s.tags.map((t) => (
              <Pill key={t.label}>
                {t.label}
                <span className="ml-1.5 tabular-nums text-muted">{t.count}</span>
              </Pill>
            ))}
          </div>
        </div>
      )}
      {s.pairing.length > 0 && (
        <p className="text-[15px] text-crust">
          <span className="text-muted">Lekker bij </span>
          {s.pairing.map((p) => p.label).join(', ')}
        </p>
      )}
      {s.drink.length > 0 && (
        <p className="flex min-w-0 items-center gap-1.5 text-[15px] text-crust">
          <Wine size={15} className="shrink-0 text-wax" aria-hidden />
          <span className="text-muted">Gedronken met</span>
          <span className="truncate">{s.drink.map((d) => d.label).join(', ')}</span>
        </p>
      )}
    </div>
  );
}

/**
 * Eén recensie: op de kaaspagina met de proever, op de pagina van een proever met de kaas, onder Proevers › Volgend met
 * allebei.
 */
export function ReviewCard({
  r,
  own,
  canReport,
  showCheese,
  withAuthor,
}: {
  r: Review;
  own?: boolean;
  canReport?: boolean;
  showCheese?: boolean;
  withAuthor?: boolean;
}) {
  const navigate = useNavigate();
  const [reported, setReported] = useState<string>();
  const extras = [r.texture, ...r.pairing].filter(Boolean).join(' · ');

  async function report() {
    const reason = prompt('Waarom meld je deze recensie? Bijvoorbeeld reclame, beledigend of niet over kaas. (Mag leeg.)');
    if (reason === null) return;
    try {
      await social!.report(r.id, reason);
      setReported('Gemeld. Dank je; een beheerder kijkt ernaar.');
    } catch (err) {
      setReported((err as Error).message);
    }
  }

  return (
    <Card className="p-4">
      {(!showCheese || withAuthor) && (
        <div className="flex items-center gap-3">
          <Avatar name={r.author} />
          <button type="button" onClick={() => navigate(`/proever/${r.userId}`)} className="min-w-0 flex-1 text-left">
            <span className="block truncate font-semibold text-crust">
              {r.author} {own && <Pill tone="herb">Jij</Pill>}
            </span>
            {r.authorCount !== undefined && <span className="block text-[13px] text-muted">{reviewCount(r.authorCount)}</span>}
          </button>
        </div>
      )}
      {showCheese && (
        <button
          type="button"
          onClick={() => navigate(`/catalogus/${encodeURIComponent(r.cheeseKey)}`)}
          className={`text-left text-[17px] font-semibold text-crust underline decoration-line underline-offset-4 hover:decoration-crust ${withAuthor ? 'mt-3 block' : ''}`}
        >
          {r.cheeseName}
        </button>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Stars value={r.rating} showNumber />
        <span className="text-sm text-muted">
          {formatDate(r.tastedOn)}
          {r.ageDays !== undefined && ` · ${formatAge(r.ageDays)} oud`}
        </span>
      </div>
      {r.tags.length > 0 && <p className="mt-2 text-[15px] text-crust">{r.tags.join(', ')}</p>}
      {r.notes && <p className="mt-2 text-[15px] whitespace-pre-line text-crust">{r.notes}</p>}
      {r.drink && (
        <p className="mt-2 flex items-start gap-1.5 text-[15px] text-crust">
          <Wine size={17} className="mt-0.5 shrink-0 text-wax" aria-hidden />
          <span>
            <span className="text-muted">Gedronken: </span>
            {r.drink}
          </span>
        </p>
      )}
      {extras && <p className="mt-1 text-sm text-muted">{extras}</p>}
      <div className="mt-3 flex items-center justify-between gap-3">
        <CheerButton id={r.id} own={own} />
        {!own && canReport && !reported && (
          <button type="button" onClick={report} className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-crust">
            <Flag size={13} aria-hidden /> Melden
          </button>
        )}
      </div>
      {reported && <p className="mt-2 text-[13px] text-muted">{reported}</p>}
    </Card>
  );
}

/** Proost: laat weten dat je een recensie waardeert. Op je eigen recensie zie je alleen hoeveel. */
function CheerButton({ id, own }: { id: string; own?: boolean }) {
  const cheer = useCheer(id);
  const requireMember = useRequireMember();
  const [error, setError] = useState<string>();
  const [n, mine] = cheer ?? [0, false];
  const label = n === 1 ? '1 proost' : `${n} proosts`;
  if (own) return n ? <span className="inline-flex items-center gap-1.5 text-[13px] text-muted"><ThumbsUp size={14} aria-hidden /> {label}</span> : <span />;
  return (
    <span className="flex items-center gap-2">
      <button
        type="button"
        aria-pressed={mine}
        onClick={() => {
          if (!requireMember('Log in om te proosten op recensies van andere proevers.')) return;
          setError(undefined);
          toggleCheer(id).catch((err: Error) => setError(err.message));
        }}
        className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition active:scale-95 ${mine ? 'bg-crust text-white' : 'bg-white text-crust ring-1 ring-line hover:ring-crust/30'}`}
      >
        <ThumbsUp size={14} aria-hidden fill={mine ? 'currentColor' : 'none'} /> Proost{n ? ` · ${n}` : ''}
      </button>
      {error && <span className="text-[13px] text-wax">{error}</span>}
    </span>
  );
}

/** Volgen of ontvolgen. Zonder account brengt hij je naar het inlogscherm; je eigen profiel krijgt geen knop. */
export function FollowButton({ userId, name, onChange }: { userId: string; name: string; onChange?: (on: boolean) => void }) {
  const account = useAccount();
  const following = useFollowing();
  const navigate = useNavigate();
  const requireMember = useRequireMember();
  const [busy, setBusy] = useState(false);
  if (account.status === 'uit' || (account.status === 'lid' && account.profile.userId === userId)) return null;
  const on = following.has(userId);

  async function toggle() {
    if (!requireMember(`Log in om ${name} te volgen.`)) return;
    if (account.status !== 'lid') return navigate('/profiel');
    setBusy(true);
    try {
      await setFollow(userId, !on);
      onChange?.(!on);
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant={on ? 'secondary' : 'primary'} size="sm" disabled={busy} onClick={toggle} className="shrink-0">
      {on ? <Check size={16} aria-hidden /> : <UserPlus size={16} aria-hidden />}
      {/* Zichtbaar kort; een schermlezer hoort ook wie en wat een tik doet. */}
      <span>
        {on ? 'Volgend' : 'Volgen'}
        <span className="sr-only">{on ? `, tik om ${name} te ontvolgen` : ` ${name}`}</span>
      </span>
    </Button>
  );
}

/** Een proever in een lijst: naam, recensies en volgers, met een volgknop. */
export function PersonRow({ p }: { p: Person }) {
  const navigate = useNavigate();
  const following = useFollowing();
  // Het aantal volgers volgt je eigen knop: ging je volgen sinds het ophalen, dan telt dat mee.
  const followers = p.followers + (following.has(p.userId) ? 1 : 0) - (p.followedByMe ? 1 : 0);
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <button type="button" onClick={() => navigate(`/proever/${p.userId}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <Avatar name={p.name} />
        <span className="min-w-0">
          <span className="block truncate font-semibold text-crust">{p.name}</span>
          <span className="block text-[13px] text-muted">
            {reviewCount(p.count)} · {followerCount(Math.max(0, followers))}
          </span>
        </span>
      </button>
      <FollowButton userId={p.userId} name={p.name} />
    </div>
  );
}

/** Voor in een lijst zonder recensies: een rustige uitnodiging. */
export function NoReviews({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center text-muted">
      <MessageSquareText className="mb-2 h-7 w-7" />
      <p>{text}</p>
    </div>
  );
}
