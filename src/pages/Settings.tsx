import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Download, Info, RefreshCw, ShieldCheck, ShieldAlert, Upload, UserRound, Users } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { db, getSetting, setSetting } from '../db/db';
import { communityEnabled, syncCommunity } from '../lib/community';
import { exportBackup, importBackup, saveBackup } from '../lib/backup';
import { requestPersistence, storageStatus } from '../lib/storage';
import { VERSION } from '../lib/version';
import { useAccount } from '../lib/social';
import { Avatar } from '../ui/Social';
import { Button, Field, Input } from '../ui/controls';
import { Card, Page, Section } from '../ui/layout';

export default function Settings() {
  const [status, setStatus] = useState<{ persisted: boolean; usedMB?: number }>();
  const [name, setName] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    storageStatus().then(setStatus);
    getSetting('senderName', '').then(setName);
  }, []);

  async function persist() {
    await requestPersistence();
    setStatus(await storageStatus());
  }

  async function doExport() {
    setBusy(true);
    try {
      await saveBackup(await exportBackup());
    } finally {
      setBusy(false);
    }
  }

  async function doImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const r = await importBackup(file);
      setMessage({ ok: true, text: `Klaar: ${r.added} toegevoegd, ${r.updated} bijgewerkt, ${r.skipped} ongewijzigd.` });
    } catch (err) {
      setMessage({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
      setStatus(await storageStatus());
    }
  }

  return (
    <Page back title="Instellingen">
      <AccountLink />

      <Section title="Opslag">
        <Card className="flex items-start gap-3 p-4">
          {status?.persisted ? <ShieldCheck className="mt-0.5 shrink-0 text-herb" /> : <ShieldAlert className="mt-0.5 shrink-0 text-wax" />}
          <div className="flex-1">
            <div className="font-medium text-crust">{status?.persisted ? 'Je data blijft bewaard' : 'De browser mag je data opruimen'}</div>
            <p className="mt-1 text-sm text-muted">
              Alles staat alleen op dit toestel
              {status?.usedMB !== undefined && ` (${status.usedMB.toLocaleString('nl-NL', { maximumFractionDigits: 1 })} MB)`}. Zet de app op je
              beginscherm en maak af en toe een back-up.
            </p>
            {status && !status.persisted && (
              <Button variant="secondary" size="sm" className="mt-3" onClick={persist}>
                Vraag om blijvende opslag
              </Button>
            )}
          </div>
        </Card>
      </Section>

      <Section title="Back-up">
        <div className="space-y-3">
          <Button variant="secondary" className="w-full" onClick={doExport} disabled={busy}>
            <Download size={20} /> Exporteer alles (JSON)
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => fileRef.current?.click()} disabled={busy}>
            <Upload size={20} /> Importeer back-up
          </Button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={doImport} />
          <p className="text-sm text-muted">Importeren voegt samen: bij dubbele items wint de nieuwste versie. Er wordt niets gewist.</p>
          {message && <p className={`text-sm ${message.ok ? 'text-herb' : 'text-wax'}`}>{message.text}</p>}
        </div>
      </Section>

      {communityEnabled && <SharedCatalog />}

      <Section title="Stinkertjes">
        <Field label="Je naam" hint="Staat bij elk stinkertje dat je verstuurt.">
          <Input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setSetting('senderName', name.trim())} autoCapitalize="words" />
        </Field>
      </Section>

      <Section title="Over">
        <Link to="/over" className="flex items-center gap-3 rounded-card bg-paper p-4 transition hover:bg-[#ece7de]">
          <Info className="shrink-0 text-crust" />
          <div className="flex-1">
            <div className="font-medium text-crust">Over à point</div>
            <div className="text-sm text-muted">Versie {VERSION} · wat is nieuw, bronnen en privacy</div>
          </div>
          <ChevronRight size={20} className="shrink-0 text-muted" />
        </Link>
      </Section>
    </Page>
  );
}

/** Inloggen voor recensies; alleen als delen aanstaat. */
function AccountLink() {
  const account = useAccount();
  if (account.status === 'uit') return null;
  const member = account.status === 'lid' ? account.profile : undefined;
  return (
    <Section title="Account">
      <Link to="/account" className="flex items-center gap-3 rounded-card bg-paper p-4 transition hover:bg-[#ece7de]">
        {member ? <Avatar name={member.name} /> : <UserRound className="shrink-0 text-crust" />}
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium text-crust">{member ? member.name : account.status === 'naam-kiezen' ? 'Kies een naam' : 'Inloggen met Google'}</div>
          <div className="text-sm text-muted">{member ? 'Je recensies, delen en uitloggen' : 'Deel je proefnotities en lees die van anderen'}</div>
        </div>
        <ChevronRight size={20} className="shrink-0 text-muted" />
      </Link>
    </Section>
  );
}

/** De gedeelde catalogus: wat erin zit, je eigen voorstellen en (voor beheerders) nakijken. */
function SharedCatalog() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const info = useLiveQuery(async () => ({
    approved: await db.community.count(),
    mine: await db.myContributions.count(),
    syncedAt: await getSetting('community.syncedAt', 0),
  }), []);
  return (
    <Section title="Gedeelde catalogus">
      <Card className="flex items-start gap-3 p-4">
        <Users className="mt-0.5 shrink-0 text-crust" />
        <div className="flex-1">
          <p className="text-sm text-muted">
            Kazen en makers die gebruikers aanvullen staan na nakijken bij iedereen in de catalogus. Je scores, notities en foto's blijven op dit
            toestel.
          </p>
          {info && (
            <p className="mt-2 text-sm text-crust">
              {info.approved} {info.approved === 1 ? 'aanvulling' : 'aanvullingen'} opgenomen
              {info.syncedAt > 0 && ` · bijgewerkt ${new Date(info.syncedAt).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => navigate('/aanvullingen')}>
              Mijn voorstellen{info?.mine ? ` (${info.mine})` : ''}
            </Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => (setBusy(true), syncCommunity(true).finally(() => setBusy(false)))}>
              <RefreshCw size={16} className={busy ? 'animate-spin' : ''} /> Nu bijwerken
            </Button>
            <Button variant="ghost" size="sm" onClick={() => navigate('/beheer')}>
              Nakijken
            </Button>
          </div>
        </div>
      </Card>
    </Section>
  );
}
