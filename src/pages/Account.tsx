import { LogIn, LogOut, MessageSquareText, Shuffle, Trash2, UserRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { chooseName, deleteAccount, lastSyncError, refreshProfile, setShareDefault, shareDefault, signIn, signOut, useAccount } from '../lib/social';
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
      {account.status === 'lid' && <Member name={account.profile.name} userId={account.profile.userId} email={account.email} />}
    </Page>
  );
}

function SignIn({ error }: { error?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-2">
      <h2 className="font-serif text-[26px] leading-tight text-crust">Deel je proefnotities</h2>
      <ul className="mt-4 space-y-3 text-[16px] text-crust">
        <li>Zie wat anderen van een kaas vinden: hun sterren, notities en wat ze erbij dronken.</li>
        <li>Deel je eigen proefmomenten, per proefmoment. Standaard deel je niets.</li>
        <li>Met wie je at en waar je kocht, blijven altijd privé. Je kaasplank blijft op dit toestel.</li>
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

function NameForm({ initial, submitLabel, onDone, onCancel }: { initial: string; submitLabel: string; onDone?: () => void; onCancel?: () => void }) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await chooseName(name);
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
      <NameForm initial={initial} submitLabel="Naam opslaan" />
      <Button variant="ghost" size="sm" onClick={() => signOut()}>
        <LogOut size={16} /> Uitloggen
      </Button>
    </div>
  );
}

function Member({ name, userId, email }: { name: string; userId: string; email?: string }) {
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState(false);
  const [byDefault, setByDefault] = useState<boolean>();
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const syncError = lastSyncError();

  useEffect(() => {
    shareDefault().then((v) => setByDefault(!!v));
  }, []);

  async function remove() {
    if (!confirm('Je profiel en al je gedeelde recensies worden verwijderd. Je proefmomenten blijven gewoon in de app. Account verwijderen?')) return;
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
              <MessageSquareText size={18} /> Mijn recensies
            </Button>
            <Button variant="ghost" size="md" onClick={() => setRenaming(true)}>
              Naam wijzigen
            </Button>
          </div>
        )}
      </div>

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

      <Section title="Inloggen">
        <div className="space-y-2">
          <Button variant="secondary" className="w-full" onClick={() => signOut()}>
            <LogOut size={20} /> Uitloggen
          </Button>
          <Button variant="ghost" size="md" className="w-full" onClick={() => signOut(true)}>
            Uitloggen op al je apparaten
          </Button>
          <p className="text-sm text-muted">Je gedeelde recensies blijven staan als je uitlogt. Je proefmomenten blijven op dit toestel.</p>
        </div>
      </Section>

      <Section title="Account verwijderen">
        <Button variant="danger" size="md" className="w-full" disabled={busy} onClick={remove}>
          <Trash2 size={18} /> Account en recensies verwijderen
        </Button>
        {message && <p className="mt-3 text-[15px] text-muted">{message}</p>}
      </Section>
    </>
  );
}
