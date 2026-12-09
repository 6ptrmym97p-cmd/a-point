import '@fontsource-variable/schibsted-grotesk';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import { loadCatalog } from './lib/catalog';
import { communityEnabled, startCommunitySync, supabase } from './lib/community';
import { startMonitoring } from './lib/monitoring';
import { requestPersistence } from './lib/storage';

// Eerst de inloggegevens uit het adres halen, dan pas foutmonitoring starten: zo komen ze nooit in een foutrapport.
supabase?.consumeRedirect();
startMonitoring();
requestPersistence();

function render() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <HashRouter>
        <App />
      </HashRouter>
    </StrictMode>,
  );
  startCommunitySync();
  // Recensies bijwerken (delen wat nog online moet); los geladen, de kaasplank heeft het niet nodig.
  if (supabase) import('./lib/social').then((m) => m.startSocialSync());
}

// Eerst de bewaarde aanvullingen uit de gedeelde catalogus inlezen, zodat makers en kazen daaruit meteen bekend zijn;
// nooit langer dan een halve seconde wachten.
if (communityEnabled) Promise.race([loadCatalog(), new Promise((r) => setTimeout(r, 500))]).finally(render);
else render();
