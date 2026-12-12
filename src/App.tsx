import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Home from './pages/Home';
// Kazen en makers staan op de startpagina (Ontdekken), dus hun detailpagina's laden direct mee.
import { CatalogDetail } from './pages/Discover';
import { MakerDetail } from './pages/Makers';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { MemberOnly } from './ui/SignInPrompt';
import { AskHost } from './ui/Sheet';
import { WhatsNew } from './ui/WhatsNew';
import { t } from './i18n';

// Ontdekken laadt meteen; andere schermen pas als je ze opent. De service worker bewaart ze daarna voor offline.
const Board = lazy(() => import('./pages/Board'));
const QuickAdd = lazy(() => import('./pages/QuickAdd'));
const CheeseDetail = lazy(() => import('./pages/CheeseDetail'));
const CheeseForm = lazy(() => import('./pages/CheeseForm'));
const TastingForm = lazy(() => import('./pages/TastingForm'));
const PurchaseForm = lazy(() => import('./pages/PurchaseForm'));
const ShopList = lazy(() => import('./pages/Shops').then((m) => ({ default: m.ShopList })));
const ShopForm = lazy(() => import('./pages/Shops').then((m) => ({ default: m.ShopForm })));
const ShopDetail = lazy(() => import('./pages/Shops').then((m) => ({ default: m.ShopDetail })));
const Wishlist = lazy(() => import('./pages/Wishlist'));
const Stats = lazy(() => import('./pages/Stats'));
const Profile = lazy(() => import('./pages/Profile'));
const SignInPage = lazy(() => import('./pages/SignIn'));
const About = lazy(() => import('./pages/About'));
const Contribute = lazy(() => import('./pages/Contribute'));
const MyContributions = lazy(() => import('./pages/Community').then((m) => ({ default: m.MyContributions })));
const Review = lazy(() => import('./pages/Community').then((m) => ({ default: m.Review })));
const Mood = lazy(() => import('./pages/Mood'));
const StinkertjeReceive = lazy(() => import('./pages/StinkertjeReceive'));
const Account = lazy(() => import('./pages/Account'));
const Reviewer = lazy(() => import('./pages/Reviewer'));
const Notifications = lazy(() => import('./pages/Notifications'));
const FollowList = lazy(() => import('./pages/Following').then((m) => ({ default: m.FollowList })));
const Proevers = lazy(() => import('./pages/Following'));

/** Een persoonlijke pagina: zonder inlog eerst inloggen (alleen als Supabase is ingesteld). */
const mine = (title: string, page: ReactNode) => <MemberOnly title={title}>{page}</MemberOnly>;

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  const { pathname } = useLocation();
  return (
    <>
      <ScrollToTop />
      <ErrorBoundary resetKey={pathname}>
        <Suspense fallback={<div className="min-h-dvh lg:pl-64" />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/plank" element={mine(t('Mijn kazen'), <Board />)} />
            <Route path="/nieuw" element={mine(t('Nieuwe proefnotitie'), <QuickAdd />)} />
            <Route path="/kaas/:id" element={mine(t('Kaas'), <CheeseDetail />)} />
            <Route path="/kaas/:id/bewerken" element={mine(t('Kaas'), <CheeseForm />)} />
            <Route path="/kaas/:cheeseId/proef" element={mine(t('Proefnotitie'), <TastingForm />)} />
            <Route path="/proef/:tastingId" element={mine(t('Proefnotitie'), <TastingForm />)} />
            <Route path="/kaas/:cheeseId/aankoop" element={mine(t('Aankoop'), <PurchaseForm />)} />
            <Route path="/aankoop/:purchaseId" element={mine(t('Aankoop'), <PurchaseForm />)} />
            <Route path="/kaasboeren" element={<ShopList />} />
            <Route path="/kaasboer/nieuw" element={mine(t('Kaasboer'), <ShopForm />)} />
            <Route path="/kaasboer/:id" element={mine(t('Kaasboer'), <ShopDetail />)} />
            <Route path="/kaasboer/:id/bewerken" element={mine(t('Kaasboer'), <ShopForm />)} />
            <Route path="/verlanglijst" element={<Wishlist />} />
            <Route path="/statistiek" element={mine(t('Jouw smaak'), <Stats />)} />
            <Route path="/profiel" element={<Profile />} />
            <Route path="/instellingen" element={<Navigate to="/profiel" replace />} />
            <Route path="/inloggen" element={<SignInPage />} />
            <Route path="/over" element={<About />} />
            <Route path="/over/:part" element={<About />} />
            <Route path="/catalogus/:id" element={<CatalogDetail />} />
            <Route path="/maker/:id" element={<MakerDetail />} />
            <Route path="/aanvullen" element={<Contribute />} />
            <Route path="/aanvullingen" element={<MyContributions />} />
            <Route path="/beheer" element={<Review />} />
            <Route path="/zin" element={<Mood />} />
            <Route path="/stinkertje" element={<StinkertjeReceive />} />
            <Route path="/account" element={<Account />} />
            <Route path="/proevers" element={<Proevers />} />
            <Route path="/meldingen" element={<Notifications />} />
            <Route path="/proever/:id" element={<Reviewer />} />
            <Route path="/proever/:id/:kind" element={<FollowList />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
      <WhatsNew />
      <AskHost />
    </>
  );
}
