import { AlertTriangle, Download, Home, RotateCw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode, useState } from 'react';
import { exportBackup, saveBackup } from '../lib/backup';
import { reportError } from '../lib/monitoring';
import { VERSION } from '../lib/version';
import { Button } from './controls';

/** Na een update kan een oud scherm-bestand ontbreken; één keer herladen haalt de nieuwe versie op. */
const isChunkError = (e: unknown) => /dynamically imported module|Importing a module script failed|Loading chunk|error loading dynamically/i.test(String((e as Error)?.message ?? e));
const RELOADED = 'a-point.herladen-na-update';

/**
 * Vangt een fout in een scherm op, zodat je niet naar een wit scherm kijkt.
 * `resetKey` (het pad) wist de fout zodra je naar een ander scherm gaat.
 */
export class ErrorBoundary extends Component<{ resetKey: string; children: ReactNode }, { error?: unknown; key: string }> {
  state: { error?: unknown; key: string } = { key: this.props.resetKey };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  static getDerivedStateFromProps(props: { resetKey: string }, state: { error?: unknown; key: string }) {
    return props.resetKey !== state.key ? { error: undefined, key: props.resetKey } : null;
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    if (isChunkError(error) && navigator.onLine && !sessionStorage.getItem(RELOADED)) {
      sessionStorage.setItem(RELOADED, '1');
      location.reload();
      return;
    }
    reportError(error, { componentStack: info.componentStack });
  }

  render() {
    if (this.state.error === undefined) return this.props.children;
    return <ErrorScreen error={this.state.error} />;
  }
}

export function ErrorScreen({ error }: { error: unknown }) {
  const [busy, setBusy] = useState(false);
  const [backupFailed, setBackupFailed] = useState(false);
  const offline = isChunkError(error) && !navigator.onLine;

  async function backup() {
    setBusy(true);
    try {
      await saveBackup(await exportBackup());
    } catch {
      setBackupFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="alert" className="pt-safe mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center lg:pl-64">
      <AlertTriangle size={32} className="text-wax" />
      <h1 className="mt-4 font-serif text-[26px] text-crust">{offline ? 'Dit scherm is nog niet offline beschikbaar' : 'Er ging iets mis'}</h1>
      <p className="mt-2 text-muted">
        {offline
          ? 'Open de app een keer met internet, dan werkt dit scherm daarna ook zonder.'
          : 'Je kazen, scores en foto’s zijn veilig: ze staan op dit toestel, en ingelogd ook in je account. Laad de app opnieuw, of maak eerst een back-up.'}
      </p>
      <div className="mt-8 flex w-full flex-col gap-3">
        <Button onClick={() => location.reload()}>
          <RotateCw size={20} /> Opnieuw laden
        </Button>
        <Button variant="secondary" onClick={backup} disabled={busy}>
          <Download size={20} /> Back-up maken
        </Button>
        <Button variant="ghost" onClick={() => (location.hash = '#/')}>
          <Home size={20} /> Naar de kaasplank
        </Button>
      </div>
      {backupFailed && <p className="mt-3 text-sm text-wax">De back-up lukte niet. Laad de app opnieuw en probeer het nog eens.</p>}
      <details className="mt-8 w-full text-left text-sm text-muted">
        <summary className="cursor-pointer">Technische details</summary>
        <pre className="mt-2 overflow-x-auto rounded-lg bg-paper p-3 text-xs whitespace-pre-wrap">
          {String((error as Error)?.message ?? error)}
          {'\n'}versie {VERSION}
        </pre>
      </details>
    </div>
  );
}
