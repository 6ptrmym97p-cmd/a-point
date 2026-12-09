import { useLiveQuery } from 'dexie-react-hooks';
import { ClipboardCheck, CloudCheck, CloudOff, LogIn, LogOut, MessageSquareText, RefreshCw, Shuffle, Trash2, TriangleAlert, UserRound, UsersRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../db/db';
import { community } from '../lib/community';
import { prepareSignOut, syncNow, takeOverDevice, useSyncStatus, wipeAfterSignOut } from '../lib/sync';
import { chooseName, deleteAccount, lastSyncError, refreshProfile, setListed, setShareDefault, shareDefault, signIn, signOut, useAccount } from '../lib/social';
import { Button, Field, Input } from '../ui/controls';
import { Card, EmptyState, Page, Section } from '../ui/layout';
import { Avatar, Switch } from '../ui/Social';

const ADJECTIVES = ['Romige', 'Nootachtige', 'Pittige', 'Belegen', 'Rokerige', 'Kruidige', 'Blauwe', 'Gouden', 'Brokkelige', 'Smeuïge', 'Stoere', 'Zachte'];
const NOUNS = ['Proever', 'Kaasschaaf', 'Korst', 'Plankmeester', 'Kaasliefhebber', 'Affineur', 'Kaasboor', 'Snijder', 'Fijnproever', 'Kazenkenner'];
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
/** Een schuilnaam voorstellen, zodat niemand zijn echte naam hoeft te gebruiken. */
const suggestName = () => `${pick(ADJECTIVES)} ${pick(NOUNS)} ${Math.floor(10 + Math.random() * 90)}`;

export default function Account() {
  const account = useAccount();
  return (
    <Page back title="Account">
      {account.status === 'uit' && <EmptyState icon={<UserRound />} title="Delen staat uit" text="Deze versie van à point heeft geen gedeelde recensies." />}
      {account.status === 'gast' && <SignIn error={account.error} />}
      {account.status === 'bezig' && <p className="mt-6 text-center text-muted">Bezig met inloggen…</p>}
      {account.status === 'fout' && (
        <div className="mt-6 space-y-4">
          <p className="text-[15px] font-medium text-wax">{account.error}</p>
          <div className="flex gap-2">
            <Button variant="secondary" size="md" onClick={() => refreshProfile()}>
              Opnieuw
            </Button>
            <Button variant="ghost" size="md" onClick={() => signOut()}>
              Uitloggen
            </Button>
          </div>
        </div>
      )}
      {account.status === 'naam-kiezen' && <ChooseName email={account.email} />}
      {account.status === 'lid' && <Member name={account.profile.name} userId={account.profile.userId} listed={account.profile.listed} email={account.email} />}
    </Page>
  );
}

function SignIn({ error }: { error?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-2">
      <h2 className="font-serif text-[26px] leading-tight text-crust">Log in en proef samen</h2>
      <ul className="mt-4 space-y-3 text-[16px] text-crust">
        <li>Je kaasplank bewaard in je account: op al je apparaten, en niets kwijt als je telefoon stukgaat. Alleen jij ziet hem.</li>
        <li>Volg andere kaasliefhebbers en zie wat zij proeven, met sterren, notities en wat ze erbij dronken.</li>
        <li>Deel je eigen proefmomenten, per proefmoment. Standaard deel je niets; met wie je at en waar je kocht, blijft altijd privé.</li>
      </ul>
      {error && <p className="mt-5 text-[15px] font-medium text-wax">{error}</p>}
      <Button
        className="mt-6 w-full"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          signIn().catch(() => setBusy(false));
        }}
      >
        <LogIn size={20} /> Inloggen met Google
      </Button>
      <p className="mt-4 text-sm text-muted">
        Google geeft à point je naam en e-mailadres. Anderen zien alleen de weergavenaam die je straks zelf kiest. Lees de{' '}
        <Link to="/over/privacy" className="underline underline-offset-4">
          privacyverklaring
        </Link>{' '}
        en de{' '}
        <Link to="/over/spelregels" className="underline underline-offset-4">
          spelregels
        </Link>
        .
      </p>
    </div>
  );
}

function NameForm({
  initial,
  submitLabel,
  askListed,
  onDone,
  onCancel,
}: {
  initial: string;
  submitLabel: string;
  /** Bij een nieuw profiel meteen vragen of je in de lijst met proevers wilt staan. */
  askListed?: boolean;
  onDone?: () => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial);
  const [listed, setListedChoice] = useState(true);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await chooseName(name, listed);
      onDone?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Weergavenaam" hint="Zo zien anderen je bij je recensies. Een schuilnaam mag; je echte naam hoeft niet.">
        <div className="flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={30} required autoComplete="nickname" />
          <Button variant="secondary" size="md" className="h-12 shrink-0" onClick={() => setName(suggestName())} aria-label="Verzin een naam" title="Verzin een naam">
            <Shuffle size={18} />
          </Button>
        </div>
      </Field>
      {askListed && <ListedSwitch checked={listed} onChange={setListedChoice} />}
      {error && <p className="text-[15px] font-medium text-wax">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="md" disabled={busy || name.trim().length < 2}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="ghost" size="md" onClick={onCancel}>
            Annuleren
          </Button>
        )}
      </div>
    </form>
  );
}

/** In de lijst met proevers staan: aan, zodat anderen je vanaf dag één kunnen vinden en volgen. */
function ListedSwitch({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <Card className="p-4">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <div id="lijst-label" className="font-medium text-crust">
            Zichtbaar in de lijst met proevers
          </div>
          <p id="lijst-uitleg" className="mt-0.5 text-[15px] text-muted">
            Dan kunnen anderen je vinden en volgen. Staat het uit, dan zien ze je alleen bij recensies die je zelf deelt.
          </p>
        </div>
        <Switch checked={checked} onChange={onChange} disabled={disabled} labelledBy="lijst-label" describedBy="lijst-uitleg" />
      </div>
    </Card>
  );
}

function ChooseName({ email }: { email?: string }) {
  const [initial] = useState(suggestName);
  return (
    <div className="mt-2 space-y-5">
      <div>
        <h2 className="font-serif text-[26px] leading-tight text-crust">Kies een naam</h2>
        <p className="mt-2 text-[15px] text-muted">
          Ingelogd{email ? ` als ${email}` : ''}. Dat e-mailadres ziet niemand anders. Door een naam te kiezen ga je akkoord met de{' '}
          <Link to="/over/spelregels" className="underline underline-offset-4">
            spelregels
          </Link>
          .
        </p>
      </div>
      <NameForm initial={initial} submitLabel="Naam opslaan" askListed />
      <Button variant="ghost" size="sm" onClick={() => signOut()}>
        <LogOut size={16} /> Uitloggen
      </Button>
    </div>
  );
}

function Member({ name, userId, listed, email }: { name: string; userId: string; listed?: boolean; email?: string }) {
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState(false);
  const [listedError, setListedError] = useState<string>();
  const [listedBusy, setListedBusy] = useState(false);
  const [byDefault, setByDefault] = useState<boolean>();
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const syncError = lastSyncError();

  useEffect(() => {
    shareDefault().then((v) => setByDefault(!!v));
  }, []);

  async function remove() {
    if (
      !confirm(
        'Je profiel, je gedeelde recensies, wie je volgt en je bewaarde kaasplank (met foto’s) worden verwijderd. Op dit apparaat blijft je kaasplank gewoon staan. Account verwijderen?',
      )
    )
      return;
    setBusy(true);
    try {
      const r = await deleteAccount();
      alert(
        r === 'alles'
          ? 'Je account is verwijderd.'
          : 'Je profiel en recensies zijn verwijderd. Je inlog kon niet worden gewist; vraag dat via de contactlink bij Over à point.',
      );
    } catch (err) {
      setMessage((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mt-2 flex items-center gap-4">
        <Avatar name={name} large />
        <div className="min-w-0 flex-1">
          <div className="truncate font-serif text-[26px] leading-tight text-crust">{name}</div>
          {email && (
            <div className="text-sm text-muted">
              <span className="block truncate">{email}</span>
              <span className="block">alleen voor jou zichtbaar</span>
            </div>
          )}
        </div>
      </div>

      <div className="mt-5">
        {renaming ? (
          <NameForm initial={name} submitLabel="Opslaan" onDone={() => setRenaming(false)} onCancel={() => setRenaming(false)} />
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="md" onClick={() => navigate(`/proever/${userId}`)}>
              <MessageSquareText size={18} /> Mijn profiel
            </Button>
            <Button variant="secondary" size="md" onClick={() => navigate('/proevers')}>
              <UsersRound size={18} /> Proevers volgen
            </Button>
            <Button variant="ghost" size="md" onClick={() => setRenaming(true)}>
              Naam wijzigen
            </Button>
          </div>
        )}
      </div>

      <Section title="Je kaasplank">
        <SyncCard />
      </Section>

      {listed !== undefined && (
        <Section title="Zichtbaarheid">
          <ListedSwitch
            checked={listed}
            disabled={listedBusy}
            onChange={async (v) => {
              setListedBusy(true);
              setListedError(undefined);
              try {
                await setListed(v);
              } catch (err) {
                setListedError((err as Error).message);
              } finally {
                setListedBusy(false);
              }
            }}
          />
          {listedError && <p className="mt-3 text-[15px] text-wax">{listedError}</p>}
        </Section>
      )}

      <Section title="Delen">
        <Card className="p-4">
          <div className="flex items-start gap-4">
            <div className="min-w-0 flex-1">
              <div id="standaard-label" className="font-medium text-crust">
                Nieuwe proefmomenten standaard delen
              </div>
              <p id="standaard-uitleg" className="mt-0.5 text-[15px] text-muted">
                Je kunt het per proefmoment altijd nog aan- of uitzetten. Met wie je at en waar je kocht, deel je nooit.
              </p>
            </div>
            {byDefault !== undefined && (
              <Switch
                checked={byDefault}
                onChange={(v) => {
                  setByDefault(v);
                  setShareDefault(v);
                }}
                labelledBy="standaard-label"
                describedBy="standaard-uitleg"
              />
            )}
          </div>
        </Card>
        {syncError && <p className="mt-3 text-[15px] text-wax">Niet alles kon gedeeld worden: {syncError}</p>}
      </Section>

      <Proposals />

      <Section title="Uitloggen">
        <SignOut />
      </Section>

      <Section title="Account verwijderen">
        <Button variant="danger" size="md" className="w-full" disabled={busy} onClick={remove}>
          <Trash2 size={18} /> Account verwijderen
        </Button>
        {message && <p className="mt-3 text-[15px] text-muted">{message}</p>}
      </Section>
    </>
  );
}

/** Je eigen voorstellen (kaasmakers, kazen) en, voor beheerders, wat er nog nagekeken moet worden. */
function Proposals() {
  const navigate = useNavigate();
  const mine = useLiveQuery(() => db.myContributions.count(), []);
  const [review, setReview] = useState<{ admin: boolean; open?: number }>();
  useEffect(() => {
    let live = true;
    community
      ?.isAdmin()
      .then(async (admin) => live && setReview({ admin, open: admin ? (await community!.queue()).length : undefined }))
      .catch(() => live && setReview({ admin: false }));
    return () => {
      live = false;
    };
  }, []);
  if (!review?.admin && !mine) return null;
  return (
    <Section title="Voorstellen">
      <div className="flex flex-wrap gap-2">
        {review?.admin && (
          <Button size="md" onClick={() => navigate('/beheer')}>
            <ClipboardCheck size={18} /> Voorstellen nakijken{review.open ? ` (${review.open})` : ''}
          </Button>
        )}
        {!!mine && (
          <Button variant="secondary" size="md" onClick={() => navigate('/aanvullingen')}>
            Mijn voorstellen ({mine})
          </Button>
        )}
      </div>
    </Section>
  );
}

const time = (at: number) =>
  new Date(at).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Hoe het bewaren in je account ervoor staat; bij een kaasplank van een ander account: kiezen om te wissen. */
function SyncCard() {
  const sync = useSyncStatus();
  const [busy, setBusy] = useState(false);
  if (sync.state === 'ander-account')
    return (
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <TriangleAlert className="mt-0.5 shrink-0 text-wax" />
          <div className="min-w-0 flex-1 text-[15px]">
            <div className="font-medium text-crust">Op dit apparaat staat de kaasplank van een ander account</div>
            <p className="mt-0.5 text-muted">
              Die zetten we niet bij jouw account. Wis dit apparaat en haal je eigen kaasplank op; de andere blijft bewaard in dat andere account.
            </p>
            <Button
              variant="secondary"
              size="md"
              className="mt-3"
              disabled={busy}
              onClick={async () => {
                if (!confirm('Alles van dit apparaat wissen en je eigen kaasplank ophalen?')) return;
                setBusy(true);
                await takeOverDevice().finally(() => setBusy(false));
              }}
            >
              Wis dit apparaat en haal mijn kaasplank op
            </Button>
          </div>
        </div>
      </Card>
    );
  const failed = sync.state === 'fout';
  return (
    <Card className="flex items-start gap-3 p-4">
      {failed ? <CloudOff className="mt-0.5 shrink-0 text-wax" /> : <CloudCheck className="mt-0.5 shrink-0 text-herb" />}
      <div className="min-w-0 flex-1 text-[15px]">
        <div className="font-medium text-crust">
          {sync.state === 'bezig' ? 'Bezig met bewaren…' : failed ? 'Nog niet alles bewaard' : 'Bewaard in je account'}
        </div>
        <p className="mt-0.5 text-muted">
          {failed
            ? sync.error
            : 'Je kazen, proefnotities, aankopen, verlanglijst en foto’s, op al je apparaten. Alleen jij ziet ze.'}
          {'at' in sync && sync.at && !failed && ` Laatst bijgewerkt ${time(sync.at)}.`}
        </p>
        {failed && (
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => syncNow()}>
            <RefreshCw size={16} /> Opnieuw
          </Button>
        )}
      </div>
    </Card>
  );
}

/** Uitloggen: eerst alles bewaren; daarna kiezen of je kaasplank op dit apparaat blijft. */
function SignOut() {
  const [step, setStep] = useState<{ everywhere: boolean; saved?: boolean; checking: boolean }>();
  async function start(everywhere: boolean) {
    setStep({ everywhere, checking: true });
    const { saved } = await prepareSignOut().catch(() => ({ saved: false }));
    setStep({ everywhere, saved, checking: false });
  }
  async function finish(wipe: boolean) {
    const everywhere = !!step?.everywhere;
    await signOut(everywhere);
    if (wipe) await wipeAfterSignOut();
  }

  if (!step)
    return (
      <div className="space-y-2">
        <Button variant="secondary" className="w-full" onClick={() => start(false)}>
          <LogOut size={20} /> Uitloggen
        </Button>
        <Button variant="ghost" size="md" className="w-full" onClick={() => start(true)}>
          Uitloggen op al je apparaten
        </Button>
        <p className="text-sm text-muted">Je gedeelde recensies blijven staan als je uitlogt.</p>
      </div>
    );
  if (step.checking) return <p className="text-[15px] text-muted">Je kaasplank wordt nog even bewaard…</p>;
  return (
    <Card className="space-y-3 p-4">
      <p className="text-[15px] text-crust">
        {step.saved
          ? 'Je kaasplank staat veilig in je account. Wil je hem ook op dit apparaat houden?'
          : 'Nog niet alles is in je account bewaard (geen verbinding?). Je kaasplank blijft daarom op dit apparaat staan.'}
      </p>
      <div className="flex flex-col gap-2">
        <Button variant="secondary" size="md" onClick={() => finish(false)}>
          <LogOut size={18} /> {step.saved ? 'Uitloggen, kaasplank hier laten' : 'Toch uitloggen'}
        </Button>
        {step.saved && (
          <Button variant="ghost" size="md" onClick={() => finish(true)}>
            Uitloggen en dit apparaat wissen
          </Button>
        )}
        <Button variant="ghost" size="md" onClick={() => setStep(undefined)}>
          Annuleren
        </Button>
      </div>
    </Card>
  );
}
