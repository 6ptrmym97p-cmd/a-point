import { registerSW } from 'virtual:pwa-register';

/**
 * Nieuwe versies snel binnenhalen. De browser kijkt uit zichzelf pas bij het openen van een pagina of er een nieuwe versie is,
 * en Safari (vooral de app op het beginscherm) blijft dan lang op de oude hangen. Daarom kijken we zelf: bij het openen, als je
 * terugkomt in de app en elk half uur. Staat de nieuwe versie klaar, dan herladen we meteen als je net binnenkomt en nog
 * niets invult; anders bij het volgende scherm dat je opent, zodat je nooit iets kwijtraakt wat je aan het typen bent.
 */
export function startUpdates(): void {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
  let arrived = Date.now();
  let pending = false;
  const typing = () => {
    const el = document.activeElement as HTMLElement | null;
    return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
  };

  registerSW({
    immediate: true,
    onNeedReload() {
      if (Date.now() - arrived < 10_000 && !typing()) location.reload();
      else pending = true;
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        if (navigator.onLine !== false) registration.update().catch(() => undefined);
      };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        arrived = Date.now();
        check();
      });
      setInterval(check, 30 * 60_000);
    },
  });
  window.addEventListener('hashchange', () => {
    if (pending) location.reload();
  });
}
