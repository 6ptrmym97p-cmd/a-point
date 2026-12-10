import { lazy, Suspense } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/community';
import { KaasstressCard } from '../ui/KaasstressCard';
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
  const legacy = LEGACY[params.get('tab') ?? ''];
  if (legacy) return <Navigate to={legacy} replace />;
  return (
    <Page title="Ontdekken" brand wide>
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
