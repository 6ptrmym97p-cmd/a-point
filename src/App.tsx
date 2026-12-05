import { Hammer } from 'lucide-react';
import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Board from './pages/Board';
import CheeseDetail from './pages/CheeseDetail';
import CheeseForm from './pages/CheeseForm';
import PurchaseForm from './pages/PurchaseForm';
import QuickAdd from './pages/QuickAdd';
import { ShopDetail, ShopForm, ShopList } from './pages/Shops';
import Stats from './pages/Stats';
import Wishlist from './pages/Wishlist';
import TastingForm from './pages/TastingForm';
import { EmptyState, Page } from './ui/layout';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Soon({ title }: { title: string }) {
  return (
    <Page title={title}>
      <EmptyState icon={<Hammer />} title="Komt eraan" text="Dit scherm wordt in een volgende stap gebouwd." />
    </Page>
  );
}

export default function App() {
  return (
    <>
      <ScrollToTop />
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
        <Route path="/instellingen" element={<Soon title="Instellingen" />} />
        <Route path="*" element={<Board />} />
      </Routes>
    </>
  );
}
