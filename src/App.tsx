import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Board from './pages/Board';
// Ontdekken en Makers horen al bij de kaasplank (tab Ontdekken), dus hun detailpagina's laden direct mee.
import { CatalogDetail } from './pages/Discover';
import { MakerDetail } from './pages/Makers';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { WhatsNew } from './ui/WhatsNew';

// De kaasplank laadt meteen; andere schermen pas als je ze opent. De service worker bewaart ze daarna voor offline.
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
const Settings = lazy(() => import('./pages/Settings'));
const About = lazy(() => import('./pages/About'));
const Contribute = lazy(() => import('./pages/Contribute'));
const MyContributions = lazy(() => import('./pages/Community').then((m) => ({ default: m.MyContributions })));
const Review = lazy(() => import('./pages/Community').then((m) => ({ default: m.Review })));
const Mood = lazy(() => import('./pages/Mood'));
const StinkertjeReceive = lazy(() => import('./pages/StinkertjeReceive'));
const Account = lazy(() => import('./pages/Account'));
const Reviewer = lazy(() => import('./pages/Reviewer'));
const FollowList = lazy(() => import('./pages/Following').then((m) => ({ default: m.FollowList })));
const People = lazy(() => import('./pages/Following').then((m) => ({ default: m.People })));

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
            <Route path="/" element={<Board />} />
            <Route path="/nieuw" element={<QuickAdd />} />
            <Route path="/kaas/:id" element={<CheeseDetail />} />
            <Route path="/kaas/:id/bewerken" element={<CheeseForm />} />
            <Route path="/kaas/:cheeseId/proef" element={<TastingForm />} />
            <Route path="/proef/:tastingId" element={<TastingForm />} />
            <Route path="/kaas/:cheeseId/aankoop" element={<PurchaseForm />} />
            <Route path="/aankoop/:purchaseId" element={<PurchaseForm />} />
            <Route path="/kaasboeren" element={<ShopList />} />
            <Route path="/kaasboer/nieuw" element={<ShopForm />} />
            <Route path="/kaasboer/:id" element={<ShopDetail />} />
            <Route path="/kaasboer/:id/bewerken" element={<ShopForm />} />
            <Route path="/verlanglijst" element={<Wishlist />} />
            <Route path="/statistiek" element={<Stats />} />
            <Route path="/instellingen" element={<Settings />} />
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
            <Route path="/proevers" element={<People />} />
            <Route path="/proever/:id" element={<Reviewer />} />
            <Route path="/proever/:id/:kind" element={<FollowList />} />
            <Route path="*" element={<Board />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
      <WhatsNew />
    </>
  );
}
