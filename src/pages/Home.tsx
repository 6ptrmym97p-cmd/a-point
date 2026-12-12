import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/community';
import { t } from '../i18n';
import { grapje } from '../lib/grapje';
import { Banner } from '../ui/Banner';
import { KaasstressCard } from '../ui/KaasstressCard';
import { LanguageButton } from '../ui/LanguageSwitch';
import { Page } from '../ui/layout';
import { DiscoverList } from './Discover';

// Wat proevers schrijven laadt apart: zonder gedeelde recensies is het er niet.
const Highlights = lazy(() => import('../ui/Highlights'));

// Oude links naar tabs van de kaasplank, toen die nog de startpagina was.
const LEGACY: Record<string, string> = {
  plank: '/plank',
  kaasboeren: '/plank?tab=kaasboeren',
  verlanglijst: '/plank?tab=verlanglijst',
  volgend: '/proevers?tab=volgend',
};

/** De startpagina: ontdek kazen en makers, en zie wat andere proevers ervan vinden. */
export default function Home() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  // Net uitgelogd: één keer een afscheid. Daarna wissen we het teken, zodat opnieuw laden het niet nog eens laat zien.
  const signedOut = (location.state as { melding?: string } | null)?.melding === 'uitgelogd';
  const [bye] = useState(() => (signedOut ? grapje('uitloggen') : undefined));
  useEffect(() => {
    if (signedOut) navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
  }, [signedOut, navigate, location.pathname, location.search]);
  const legacy = LEGACY[params.get('tab') ?? ''];
  if (legacy) return <Navigate to={legacy} replace />;
  return (
    <Page title={t('Ontdekken')} brand wide actions={<LanguageButton className="lg:hidden" />}>
      {bye && <Banner>{bye}</Banner>}
      <DiscoverList
        top={
          <>
            {supabase && (
              <Suspense fallback={null}>
                <Highlights />
              </Suspense>
            )}
            <KaasstressCard className="lg:max-w-xl" />
          </>
        }
      />
    </Page>
  );
}
