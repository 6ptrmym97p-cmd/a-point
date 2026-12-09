import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../ui/controls';
import { Page } from '../ui/layout';
import { useMember } from '../ui/member';
import { SignInPrompt } from '../ui/SignInPrompt';

/** Inloggen vanaf een knop die iets wil bewaren (beoordelen, verlanglijst, proosten); daarna terug naar die pagina. */
export default function SignInPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { needsLogin } = useMember();
  const raw = params.get('terug') ?? '/';
  // Alleen terug naar een pagina van de app zelf.
  const back = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
  if (!needsLogin) return <Navigate to={back} replace />;
  return (
    <Page back title="Inloggen">
      <SignInPrompt title="Log in om mee te doen" text={params.get('waarom') ?? 'Houd je eigen kaasplank bij, volg proevers en deel je recensies.'} back={back}>
        <Button variant="ghost" className="mt-2 w-full" onClick={() => navigate(-1)}>
          Niet nu
        </Button>
      </SignInPrompt>
    </Page>
  );
}
