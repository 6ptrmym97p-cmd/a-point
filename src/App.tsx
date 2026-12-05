import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Board from './pages/Board';
import CheeseDetail from './pages/CheeseDetail';
import CheeseForm from './pages/CheeseForm';
import { MyContributions, Review } from './pages/Community';
import Contribute from './pages/Contribute';
import { CatalogDetail } from './pages/Discover';
import { MakerDetail } from './pages/Makers';
import Mood from './pages/Mood';
import PurchaseForm from './pages/PurchaseForm';
import QuickAdd from './pages/QuickAdd';
import { ShopDetail, ShopForm, ShopList } from './pages/Shops';
import Settings from './pages/Settings';
import Stats from './pages/Stats';
import StinkertjeReceive from './pages/StinkertjeReceive';
import Wishlist from './pages/Wishlist';
import TastingForm from './pages/TastingForm';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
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
        <Route path="/instellingen" element={<Settings />} />
        <Route path="/catalogus/:id" element={<CatalogDetail />} />
        <Route path="/maker/:id" element={<MakerDetail />} />
        <Route path="/aanvullen" element={<Contribute />} />
        <Route path="/aanvullingen" element={<MyContributions />} />
        <Route path="/beheer" element={<Review />} />
        <Route path="/zin" element={<Mood />} />
        <Route path="/stinkertje" element={<StinkertjeReceive />} />
        <Route path="*" element={<Board />} />
      </Routes>
    </>
  );
}
