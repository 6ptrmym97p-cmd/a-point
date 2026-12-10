import { LogIn } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useMember } from './member';
import { signIn, useAccount } from '../lib/social';
import { CheeseArt } from './CheeseArt';
import { Button } from './controls';
import { Page } from './layout';

/** Uitleg en de inlogknop. `back` is de pagina waar je na het inloggen weer uitkomt. */
export function SignInPrompt({ title, text, back, children }: { title: string; text: string; back?: string; children?: ReactNode }) {
  const { pathname, search } = useLocation();
  const account = useAccount();
  const [busy, setBusy] = useState(false);
  const error = account.status === 'gast' ? account.error : undefined;
  return (
    <div className="mx-auto mt-4 flex max-w-md flex-col items-center text-center lg:mt-10">
      <CheeseArt style="halfhard" className="w-36" />
      <h2 className="mt-4 font-serif text-[28px] leading-tight text-crust">{title}</h2>
      <p className="mt-2 text-[16px] text-muted">{text}</p>
      {error && <p className="mt-4 text-[15px] font-medium text-wax">{error}</p>}
      <Button
        className="mt-6 w-full"
        disabled={busy || account.status === 'bezig'}
        onClick={() => {
          setBusy(true);
          signIn(`#${back ?? pathname + search}`).catch(() => setBusy(false));
        }}
      >
        <LogIn size={20} /> Inloggen met Google
      </Button>
      {children}
      <p className="mt-5 text-sm text-muted">
        Google geeft à point je naam en e-mailadres. Anderen zien alleen de naam die je zelf kiest. Lees de{' '}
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

/** Een persoonlijke pagina: zonder inlog de uitnodiging om in te loggen, met de titel van die pagina erboven. */
export function MemberOnly({ title, children }: { title: string; children: ReactNode }) {
  const { needsLogin, busy } = useMember();
  if (!needsLogin) return children;
  return (
    <Page title={title}>
      {busy ? (
        <p className="mt-10 text-center text-muted">Bezig met inloggen…</p>
      ) : (
        <SignInPrompt
          title="Log in voor je eigen kaasplank"
          text="Houd bij wat je proeft en wat je nog wilt proberen, met sterren, notities en waar je het kocht. Bewaard in je account, op al je apparaten."
        >
          <ExploreLink />
        </SignInPrompt>
      )}
    </Page>
  );
}

function ExploreLink() {
  const navigate = useNavigate();
  return (
    <Button variant="ghost" className="mt-2 w-full" onClick={() => navigate('/')}>
      Eerst rondkijken
    </Button>
  );
}
