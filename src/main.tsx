import '@fontsource-variable/schibsted-grotesk';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { loadLanguage } from './i18n';
import './index.css';
import { loadCatalog } from './lib/catalog';
import { communityEnabled, startCommunitySync, supabase } from './lib/community';
import { startMonitoring } from './lib/monitoring';
import { requestPersistence } from './lib/storage';
import { startUpdates } from './lib/update';

// Eerst de inloggegevens uit het adres halen, dan pas foutmonitoring starten: zo komen ze nooit in een foutrapport.
supabase?.consumeRedirect();
startMonitoring();
requestPersistence();
startUpdates();

// Als een app: niet inzoomen. Safari op iOS negeert user-scalable=no in de viewport-tag, maar luistert wel hiernaar.
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });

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
  // Je kaasplank in je account (ingelogd met Google): op de achtergrond synchroniseren.
  if (supabase) import('./lib/sync').then((m) => m.startAccountSync());
}

// Eerst de taal laden, en de bewaarde aanvullingen uit de gedeelde catalogus inlezen zodat makers en kazen daaruit meteen
// bekend zijn; op die aanvullingen nooit langer dan een halve seconde wachten.
const catalogReady = communityEnabled ? Promise.race([loadCatalog(), new Promise((r) => setTimeout(r, 500))]) : undefined;
Promise.allSettled([loadLanguage(), catalogReady]).finally(render);
