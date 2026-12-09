import { useLiveQuery } from 'dexie-react-hooks';
import { Flag, Inbox, LogIn, LogOut, ShieldCheck, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../db/db';
import type { CatalogEntry } from '../db/types';
import { loadCatalog } from '../lib/catalog';
import { community, communityEnabled, refreshMine, supabase, syncCommunity, withdrawContribution } from '../lib/community';
import { social } from '../lib/social';
import type { ReportedReview } from '../lib/social/api';
import { ReviewCard as PublicReview } from '../ui/Social';
import type { Contribution, ContributionStatus } from '../lib/community/merge';
import { formatDate } from '../lib/format';
import { makerById } from '../lib/makers';
import { FIELD_LABEL, showValue } from '../lib/community/labels';
import { StatusPill } from '../ui/Community';
import { Button, Field, Input } from '../ui/controls';
import { Card, EmptyState, Page, Section } from '../ui/layout';

const day = (iso?: string | null) => (iso ? formatDate(iso.slice(0, 10)) : '');

/** Waar een voorstel over gaat, en waar je het na opname terugvindt. */
function describe(c: Contribution, catalog: CatalogEntry[]) {
  const name = typeof c.data.name === 'string' ? c.data.name : undefined;
  if (!c.target)
    return {
      title: `${c.kind === 'maker' ? 'Nieuwe maker' : 'Nieuwe kaas'}: ${name ?? '?'}`,
      href: c.kind === 'maker' ? `/maker/${encodeURIComponent('c:' + c.id)}` : `/catalogus/${encodeURIComponent('c:' + c.id)}`,
      before: {} as Record<string, unknown>,
    };
  const current = c.kind === 'maker' ? makerById(c.target) : catalog.find((e) => e.id === c.target);
  return {
    title: `Verbetering op ${current?.name ?? c.target}`,
    href: c.kind === 'maker' ? `/maker/${encodeURIComponent(c.target)}` : `/catalogus/${encodeURIComponent(c.target)}`,
    before: (current ?? {}) as Record<string, unknown>,
  };
}

/** De velden van een voorstel; bij een verbetering met wat er nu staat ernaast. */
function Changes({ c, before }: { c: Contribution; before: Record<string, unknown> }) {
  return (
    <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[15px]">
      {Object.entries(c.data).map(([k, v]) => (
        <div key={k} className="col-span-2 grid grid-cols-subgrid">
          <dt className="text-muted">{FIELD_LABEL[k] ?? k}</dt>
          <dd className="text-crust">
            {c.target && (
              <>
                <span className="text-muted line-through">{showValue(k, before[k])}</span> →{' '}
              </>
            )}
            <span className="font-medium">{showValue(k, v)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Je eigen voorstellen en hoe het ermee staat. */
export function MyContributions() {
  const navigate = useNavigate();
  const mine = useLiveQuery(() => db.myContributions.orderBy('createdAt').reverse().toArray(), []);
  const catalog = useLiveQuery(() => loadCatalog(), []);
  useEffect(() => {
    refreshMine().catch(() => undefined);
  }, []);

  return (
    <Page back title="Mijn voorstellen">
      {!mine || !catalog ? null : mine.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title="Nog geen voorstellen"
          text="Mis je een kaas of maker, of klopt er iets niet? Vul het aan via de kaas- of makerpagina."
        />
      ) : (
        <div className="mt-2 space-y-3">
          {mine.map((c) => {
            const d = describe(c, catalog);
            return (
              <Card key={c.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-crust">{c.label}</div>
                    <div className="text-[13px] text-muted">Ingestuurd {day(c.createdAt)}</div>
                  </div>
                  <StatusPill status={c.status} />
                </div>
                {c.status === 'rejected' && c.reviewNote && <p className="mt-2 text-[15px] text-crust">“{c.reviewNote}”</p>}
                <div className="mt-3 flex gap-2">
                  {c.status === 'approved' && (
                    <Button variant="secondary" size="sm" onClick={() => navigate(d.href)}>
                      Bekijk
                    </Button>
                  )}
                  {c.status === 'pending' && (
                    <Button variant="ghost" size="sm" onClick={() => withdrawContribution(c.id).catch((e) => alert((e as Error).message))}>
                      Intrekken
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </Page>
  );
}

type State = 'laden' | 'inloggen' | 'geen-beheerder' | 'beheer';

/** Ben je ingelogd met een mail, en ben je dan beheerder? */
async function adminState(): Promise<{ state: State; error?: string }> {
  try {
    // Net terug van Google? Dan eerst de inlog afronden.
    await supabase?.token().catch(() => undefined);
    const account = community?.account();
    if (!account || account.anonymous) return { state: 'inloggen' };
    return { state: (await community!.isAdmin()) ? 'beheer' : 'geen-beheerder' };
  } catch (err) {
    return { state: 'inloggen', error: (err as Error).message };
  }
}

/** Nakijken: alleen voor beheerders (tabel admins in Supabase). */
export function Review() {
  const [state, setState] = useState<State>('laden');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    adminState().then((r) => {
      if (!live) return;
      setState(r.state);
      if (r.error) setError(r.error);
    });
    return () => {
      live = false;
    };
  }, []);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!communityEnabled)
    return (
      <Page back title="Nakijken">
        <EmptyState icon={<ShieldCheck />} title="De gedeelde catalogus staat nog uit" />
      </Page>
    );

  const signOut = (
    <Button variant="ghost" size="sm" onClick={() => community!.signOut().then(() => (setSent(false), setState('inloggen')))}>
      <LogOut size={16} /> Uitloggen
    </Button>
  );

  return (
    <Page back title="Nakijken" actions={state === 'beheer' || state === 'geen-beheerder' ? signOut : undefined}>
      {state === 'inloggen' && (
        <form
          className="mt-2 space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              if (!sent) {
                await community!.sendLogin(email.trim());
                setSent(true);
              } else {
                await community!.verifyLogin(email.trim(), code);
                const r = await adminState();
                setState(r.state);
                if (r.error) throw new Error(r.error);
              }
            });
          }}
        >
          <p className="text-[15px] text-muted">Voor beheerders van de gedeelde catalogus. Je krijgt een mail met een inloglink of een code.</p>
          <Field label="E-mailadres">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required disabled={sent} />
          </Field>
          {sent && (
            <Field label="Code uit de mail" hint="Of tik op de link in de mail; die opent de app en logt je in.">
              <Input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" required />
            </Field>
          )}
          {error && <p className="text-[15px] font-medium text-wax">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>
            {sent ? 'Inloggen' : 'Stuur inlogmail'}
          </Button>
          {supabase && !sent && (
            <Button variant="secondary" className="w-full" onClick={() => supabase!.signInWithGoogle('#/beheer')}>
              <LogIn size={20} /> Of log in met Google
            </Button>
          )}
        </form>
      )}
      {state === 'geen-beheerder' && (
        <EmptyState icon={<ShieldCheck />} title="Dit account is geen beheerder" text="Voeg het toe aan de tabel admins in Supabase (zie README)." />
      )}
      {state === 'beheer' && (
        <>
          {social && <Reported />}
          <Queue />
        </>
      )}
    </Page>
  );
}

function Queue() {
  const [items, setItems] = useState<{ queue: Contribution[]; done: Contribution[]; catalog: CatalogEntry[] }>();
  const [error, setError] = useState<string>();
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all([community!.queue(), community!.reviewed(), loadCatalog()]).then(
      ([queue, done, catalog]) => live && setItems({ queue, done, catalog }),
      (err) => live && setError((err as Error).message),
    );
    return () => {
      live = false;
    };
  }, [version]);

  async function review(id: string, status: ContributionStatus, note?: string) {
    try {
      await community!.review(id, status, note);
      await syncCommunity(true);
      setVersion((v) => v + 1);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (error) return <p className="mt-4 text-[15px] font-medium text-wax">{error}</p>;
  if (!items) return null;
  return (
    <>
      <Section title={`Te doen (${items.queue.length})`}>
        {items.queue.length === 0 ? (
          <EmptyState icon={<Inbox />} title="Niets na te kijken" />
        ) : (
          <div className="space-y-3">
            {items.queue.map((c) => (
              <ReviewCard key={c.id} c={c} catalog={items.catalog} onReview={review} />
            ))}
          </div>
        )}
      </Section>
      {items.done.length > 0 && (
        <Section title="Nagekeken">
          <div className="divide-y divide-line border-y border-line">
            {items.done.map((c) => (
              <div key={c.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-crust">{describe(c, items.catalog).title}</div>
                  <div className="text-[13px] text-muted">
                    {day(c.reviewedAt)}
                    {c.reviewNote && ` · “${c.reviewNote}”`}
                  </div>
                </div>
                <StatusPill status={c.status} />
                <Button variant="ghost" size="sm" onClick={() => review(c.id, 'pending')}>
                  Terugzetten
                </Button>
              </div>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}

function ReviewCard({ c, catalog, onReview }: { c: Contribution; catalog: CatalogEntry[]; onReview: (id: string, s: ContributionStatus, note?: string) => Promise<void> }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const d = describe(c, catalog);
  const act = (s: ContributionStatus, n?: string) => {
    setBusy(true);
    onReview(c.id, s, n).finally(() => setBusy(false));
  };
  return (
    <Card className="p-4">
      <div className="font-semibold text-crust">{d.title}</div>
      <div className="text-[13px] text-muted">Ingestuurd {day(c.createdAt)}</div>
      <Changes c={c} before={d.before} />
      {c.note && <p className="mt-3 rounded-lg bg-paper px-3 py-2 text-[15px] break-words text-crust">{c.note}</p>}
      {rejecting ? (
        <div className="mt-4 space-y-3">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Waarom niet? (mag leeg; de inzender ziet dit)" maxLength={500} />
          <div className="flex gap-2">
            <Button variant="danger" size="md" disabled={busy} onClick={() => act('rejected', note.trim() || undefined)}>
              Afwijzen
            </Button>
            <Button variant="ghost" size="md" onClick={() => setRejecting(false)}>
              Annuleren
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex gap-2">
          <Button size="md" disabled={busy} onClick={() => act('approved')}>
            Opnemen
          </Button>
          <Button variant="secondary" size="md" disabled={busy} onClick={() => setRejecting(true)}>
            Afwijzen…
          </Button>
        </div>
      )}
    </Card>
  );
}

/** Gemelde recensies: verbergen, of de melding afhandelen als er niets aan de hand is. */
function Reported() {
  const [items, setItems] = useState<ReportedReview[]>();
  const [error, setError] = useState<string>();
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    social!.reported().then(
      (r) => live && setItems(r),
      (err: Error) => live && setError(err.message),
    );
    return () => {
      live = false;
    };
  }, [version]);

  async function act(fn: () => Promise<void>) {
    try {
      await fn();
      setVersion((v) => v + 1);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (error) return <p className="mt-4 text-[15px] font-medium text-wax">{error}</p>;
  if (!items?.length) return null;
  return (
    <Section title={`Gemelde recensies (${items.length})`}>
      <div className="space-y-3">
        {items.map((r) => (
          <div key={r.id}>
            <PublicReview r={r} />
            <div className="mt-2 flex flex-wrap items-center gap-2 px-1">
              <span className="mr-auto flex items-center gap-1.5 text-[13px] text-muted">
                <Flag size={13} /> {r.reports}× gemeld{r.reasons.length > 0 && `: ${r.reasons.map((x) => `“${x}”`).join(', ')}`}
              </span>
              <Button variant="danger" size="sm" onClick={() => act(() => social!.hide(r.id))}>
                Verbergen
              </Button>
              <Button variant="ghost" size="sm" onClick={() => act(() => social!.dismissReports(r.id))}>
                Niets aan de hand
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}
