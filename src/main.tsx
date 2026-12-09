import '@fontsource-variable/schibsted-grotesk';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import { loadCatalog } from './lib/catalog';
import { communityEnabled, startCommunitySync } from './lib/community';
import { consumeLoginRedirect } from './lib/community/backend';
import { startMonitoring } from './lib/monitoring';
import { requestPersistence } from './lib/storage';

// Eerst de inlogsleutels uit het adres halen, dan pas foutmonitoring starten: zo komen ze nooit in een foutrapport.
if (communityEnabled) consumeLoginRedirect();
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
}

// Eerst de bewaarde aanvullingen uit de gedeelde catalogus inlezen, zodat makers en kazen daaruit meteen bekend zijn;
// nooit langer dan een halve seconde wachten.
if (communityEnabled) Promise.race([loadCatalog(), new Promise((r) => setTimeout(r, 500))]).finally(render);
else render();
