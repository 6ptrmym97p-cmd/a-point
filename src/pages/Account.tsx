import { useLiveQuery } from 'dexie-react-hooks';
import { ClipboardCheck, CloudCheck, CloudOff, LogIn, LogOut, RefreshCw, Shuffle, Trash2, TriangleAlert, UserRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../db/db';
import { lang, locale, t } from '../i18n';
import { community } from '../lib/community';
import { prepareSignOut, syncNow, takeOverDevice, useSyncStatus, wipeAfterSignOut } from '../lib/sync';
import { useGrapje } from '../lib/grapje';
import { chooseName, deleteAccount, lastSyncError, refreshProfile, setListed, setShareDefault, shareDefault, signIn, signOut, useAccount } from '../lib/social';
import { Button, Field, Input } from '../ui/controls';
import { Card, EmptyState, List, ListRow, Page, Section } from '../ui/layout';
import { Avatar, Switch } from '../ui/Social';
import { ask, tell } from '../ui/ask';

const NAMES = {
  nl: [
    ['Romige', 'Nootachtige', 'Pittige', 'Belegen', 'Rokerige', 'Kruidige', 'Blauwe', 'Gouden', 'Brokkelige', 'Smeuïge', 'Stoere', 'Zachte'],
    ['Proever', 'Kaasschaaf', 'Korst', 'Plankmeester', 'Kaasliefhebber', 'Affineur', 'Kaasboor', 'Snijder', 'Fijnproever', 'Kazenkenner'],
  ],
  en: [
    ['Creamy', 'Nutty', 'Sharp', 'Aged', 'Smoky', 'Spicy', 'Blue', 'Golden', 'Crumbly', 'Gooey', 'Bold', 'Mellow'],
    ['Taster', 'Cheese Slicer', 'Rind', 'Board Master', 'Cheese Lover', 'Affineur', 'Cheese Iron', 'Carver', 'Gourmet', 'Connoisseur'],
  ],
};
const [ADJECTIVES, NOUNS] = NAMES[lang];
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
/** Een schuilnaam voorstellen, zodat niemand zijn echte naam hoeft te gebruiken. */
const suggestName = () => `${pick(ADJECTIVES)} ${pick(NOUNS)} ${Math.floor(10 + Math.random() * 90)}`;

export default function Account() {
  const account = useAccount();
  return (
    <Page back title={t('Account en privacy')}>
      {account.status === 'uit' && <EmptyState icon={<UserRound />} title={t('Delen staat uit')} />}
      {account.status === 'gast' && <SignIn error={account.error} />}
      {account.status === 'bezig' && <p className="mt-6 text-center text-muted">{t('Bezig met inloggen…')}</p>}
      {account.status === 'fout' && (
        <div className="mt-6 space-y-4">
          <p className="text-[15px] font-medium text-wax">{account.error}</p>
          <div className="flex gap-2">
            <Button variant="secondary" size="md" onClick={() => refreshProfile()}>
              {t('Opnieuw')}
            </Button>
            <Button variant="ghost" size="md" onClick={() => signOut()}>
              {t('Uitloggen')}
            </Button>
          </div>
        </div>
      )}
      {account.status === 'naam-kiezen' && <ChooseName email={account.email} />}
      {account.status === 'lid' && <Member name={account.profile.name} listed={account.profile.listed} email={account.email} />}
    </Page>
  );
}

export function SignIn({ error }: { error?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-2">
      <h2 className="font-serif text-[26px] leading-tight text-crust">{t('Log in en proef samen')}</h2>
      <p className="mt-2 text-[16px] text-muted">{t('Houd je kaasplank bij, volg proevers en deel je recensies.')}</p>
      {error && <p className="mt-5 text-[15px] font-medium text-wax">{error}</p>}
      <Button
        className="mt-6 w-full"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          signIn('#/profiel').catch(() => setBusy(false));
        }}
      >
        <LogIn size={20} /> {t('Inloggen met Google')}
      </Button>
      <p className="mt-4 text-sm text-muted">
        {t('Anderen zien alleen de naam die je zelf kiest.')}{' '}
        <Link to="/over/privacy" className="underline underline-offset-4">
          {t('Privacy')}
        </Link>
        {' · '}
        <Link to="/over/spelregels" className="underline underline-offset-4">
          {t('Spelregels')}
        </Link>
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
      <Field label={t('Weergavenaam')} hint={t('Een schuilnaam mag.')}>
        <div className="flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={30} required autoComplete="nickname" />
          <Button variant="secondary" size="md" className="h-12 shrink-0" onClick={() => setName(suggestName())} aria-label={t('Verzin een naam')} title={t('Verzin een naam')}>
            <Shuffle size={18} />
          </Button>
        </div>
      </Field>
      {askListed && <ListedSwitch checked={listed} onChange={setListedChoice} />}
      {error && <p className="text-[15px] font-medium text-wax">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size={onCancel ? 'md' : 'lg'} className={onCancel ? '' : 'w-full'} disabled={busy || name.trim().length < 2}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="ghost" size="md" onClick={onCancel}>
            {t('Annuleren')}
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
            {t('Zichtbaar in de lijst met proevers')}
          </div>
          <p id="lijst-uitleg" className="mt-0.5 text-[15px] text-muted">
            {t('Anderen kunnen je vinden en volgen.')}
          </p>
        </div>
        <Switch checked={checked} onChange={onChange} disabled={disabled} labelledBy="lijst-label" describedBy="lijst-uitleg" />
      </div>
    </Card>
  );
}

export function ChooseName({ email }: { email?: string }) {
  const [initial] = useState(suggestName);
  const grap = useGrapje('proevernaam');
  return (
    <div className="mt-2 space-y-5">
      <div>
        <h2 className="font-serif text-[26px] leading-tight text-crust">{t('Kies een naam')}</h2>
        {grap && <p className="mt-1 text-[16px] font-medium text-crust">{grap}</p>}
        <p className="mt-2 text-[15px] text-muted">
          {email && `${t('Ingelogd als {email}.', { email })} `}
          {t('Met een naam ga je akkoord met de')}{' '}
          <Link to="/over/spelregels" className="underline underline-offset-4">
            {t('spelregels')}
          </Link>
          .
        </p>
      </div>
      <NameForm initial={initial} submitLabel={t('Naam opslaan')} askListed />
      <Button variant="ghost" size="md" className="w-full text-muted" onClick={() => signOut()}>
        {t('Uitloggen')}
      </Button>
    </div>
  );
}

function Member({ name, listed, email }: { name: string; listed?: boolean; email?: string }) {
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
      !(await ask({
        title: t('Account verwijderen?'),
        text: t('Je profiel, recensies en kaasplank met foto’s gaan weg. Dit kun je niet ongedaan maken.'),
        ok: t('Account verwijderen'),
        danger: true,
      }))
    )
      return;
    setBusy(true);
    try {
      const r = await deleteAccount();
      await tell(
        r === 'alles' ? t('Je account is verwijderd.') : t('Je profiel en recensies zijn verwijderd, je inlog nog niet. Neem contact op via Over à point.'),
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
          {email && <div className="truncate text-sm text-muted">{email}</div>}
        </div>
      </div>

      <div className="mt-5">
        {renaming ? (
          <NameForm initial={name} submitLabel={t('Opslaan')} onDone={() => setRenaming(false)} onCancel={() => setRenaming(false)} />
        ) : (
          <Button variant="secondary" size="md" onClick={() => setRenaming(true)}>
            {t('Naam wijzigen')}
          </Button>
        )}
      </div>

      <Section title={t('Je kaasplank')}>
        <SyncCard />
      </Section>

      <Section title={t('Privacy')}>
        <List>
          {listed !== undefined && (
            <ListRow
              id="lijst-label"
              title={t('Zichtbaar in de lijst met proevers')}
              detail={<span id="lijst-uitleg">{t('Anderen kunnen je vinden en volgen.')}</span>}
              trailing={
                <Switch
                  checked={listed}
                  disabled={listedBusy}
                  labelledBy="lijst-label"
                  describedBy="lijst-uitleg"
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
              }
            />
          )}
          <ListRow
            id="standaard-label"
            title={t('Nieuwe proefmomenten standaard delen')}
            trailing={
              byDefault !== undefined && (
                <Switch
                  checked={byDefault}
                  onChange={(v) => {
                    setByDefault(v);
                    setShareDefault(v);
                  }}
                  labelledBy="standaard-label"
                />
              )
            }
          />
        </List>
        {listedError && <p className="mt-3 text-[15px] text-wax">{listedError}</p>}
        {syncError && <p className="mt-3 text-[15px] text-wax">{t('Niet alles kon gedeeld worden:')} {syncError}</p>}
      </Section>

      <div className="mt-10 space-y-2">
        <SignOut />
        <Button variant="ghost" size="md" className="w-full text-wax hover:bg-wax/5" disabled={busy} onClick={remove}>
          <Trash2 size={18} /> {t('Account verwijderen')}
        </Button>
        {message && <p className="mt-3 text-[15px] text-muted">{message}</p>}
      </div>
    </>
  );
}

/** Je eigen voorstellen (kaasmakers, kazen) en, voor beheerders, wat er nog nagekeken moet worden. */
export function Proposals() {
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
    <Section title={t('Voorstellen')}>
      <div className="flex flex-wrap gap-2">
        {review?.admin && (
          <Button size="md" onClick={() => navigate('/beheer')}>
            <ClipboardCheck size={18} /> {t('Voorstellen nakijken')}{review.open ? ` (${review.open})` : ''}
          </Button>
        )}
        {!!mine && (
          <Button variant="secondary" size="md" onClick={() => navigate('/aanvullingen')}>
            {t('Mijn voorstellen')} ({mine})
          </Button>
        )}
      </div>
    </Section>
  );
}

const time = (at: number) =>
  new Date(at).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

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
            <div className="font-medium text-crust">{t('Op dit apparaat staat de kaasplank van een ander account')}</div>
            <p className="mt-0.5 text-muted">{t('Die blijft bewaard in dat andere account.')}</p>
            <Button
              variant="secondary"
              size="md"
              className="mt-3"
              disabled={busy}
              onClick={async () => {
                if (!(await ask({ title: t('Alles van dit apparaat wissen en je eigen kaasplank ophalen?'), ok: t('Wis en haal mijn kaasplank op'), danger: true }))) return;
                setBusy(true);
                await takeOverDevice().finally(() => setBusy(false));
              }}
            >
              {t('Wis en haal mijn kaasplank op')}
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
          {sync.state === 'bezig' ? t('Bezig met bewaren…') : failed ? t('Nog niet alles bewaard') : t('Bewaard in je account')}
        </div>
        {(failed || ('at' in sync && sync.at)) && (
          <p className="mt-0.5 text-muted">{failed ? sync.error : 'at' in sync && sync.at && t('Bijgewerkt {tijd}', { tijd: time(sync.at) })}</p>
        )}
        {failed && (
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => syncNow()}>
            <RefreshCw size={16} /> {t('Opnieuw')}
          </Button>
        )}
      </div>
    </Card>
  );
}

/** Uitloggen: eerst alles in je account bewaren, dan dit apparaat wissen. Zonder verbinding wacht je liever even. */
function SignOut() {
  const navigate = useNavigate();
  const [step, setStep] = useState<{ everywhere: boolean; checking: boolean; unsaved?: boolean }>();
  async function finish(everywhere: boolean, wipe: boolean) {
    await signOut(everywhere);
    if (wipe) await wipeAfterSignOut();
    // Ontdekken zegt dan even gedag.
    navigate('/', { replace: true, state: { melding: 'uitgelogd' } });
  }
  async function start(everywhere: boolean) {
    setStep({ everywhere, checking: true });
    const { saved } = await prepareSignOut().catch(() => ({ saved: false }));
    if (saved) return finish(everywhere, true);
    setStep({ everywhere, checking: false, unsaved: true });
  }

  if (!step)
    return (
      <div className="space-y-2">
        <Button variant="secondary" className="w-full" onClick={() => start(false)}>
          <LogOut size={20} /> {t('Uitloggen')}
        </Button>
        <Button variant="ghost" size="md" className="w-full" onClick={() => start(true)}>
          {t('Uitloggen op al je apparaten')}
        </Button>
      </div>
    );
  if (step.checking) return <p className="text-[15px] text-muted">{t('Bezig met bewaren…')}</p>;
  return (
    <Card className="space-y-3 p-4">
      <p className="text-[15px] text-crust">{t('Nog niet alles is bewaard. Geen verbinding?')}</p>
      <div className="flex flex-col gap-2">
        <Button size="md" onClick={() => start(step.everywhere)}>
          <RefreshCw size={18} /> {t('Opnieuw proberen')}
        </Button>
        <Button variant="secondary" size="md" onClick={() => finish(step.everywhere, false)}>
          <LogOut size={18} /> {t('Toch uitloggen')}
        </Button>
        <Button variant="ghost" size="md" onClick={() => setStep(undefined)}>
          {t('Annuleren')}
        </Button>
      </div>
    </Card>
  );
}
