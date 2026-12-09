import { scrubUrl } from './scrub';

/**
 * Foutmonitoring met Sentry (of GlitchTip, dat dezelfde SDK spreekt). Staat aan zodra VITE_SENTRY_DSN is ingesteld;
 * zonder DSN komt de SDK niet eens in de build. We sturen alleen de fout zelf: geen IP-adres, geen gebruikersgegevens,
 * geen kaasnamen uit adressen en geen inhoud van stinkertjes.
 */
const DSN = import.meta.env.VITE_SENTRY_DSN;
const loadSdk = DSN ? () => import('@sentry/browser') : undefined;

type Sdk = typeof import('@sentry/browser');
let sdk: Promise<Sdk | undefined> | undefined;

export const monitoringEnabled = !!DSN;

export function startMonitoring(): void {
  if (!loadSdk || sdk) return;
  sdk = loadSdk()
    .then((S) => {
      S.init({
        dsn: DSN,
        release: `a-point@${__APP_VERSION__}+${__APP_COMMIT__}`,
        environment: import.meta.env.MODE,
        // Geen gebruikersgegevens, cookies, headers, zoekparameters of inhoud van verzoeken.
        dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
        tracesSampleRate: 0,
        beforeSend(event) {
          delete event.user;
          if (event.request?.url) event.request.url = scrubUrl(event.request.url);
          if (event.request) delete event.request.headers;
          return event;
        },
        beforeBreadcrumb(crumb) {
          if (crumb.category === 'console') return null;
          const data = crumb.data as Record<string, unknown> | undefined;
          for (const k of ['url', 'from', 'to'] as const) if (typeof data?.[k] === 'string') data[k] = scrubUrl(data[k] as string);
          return crumb;
        },
      });
      return S;
    })
    .catch(() => undefined);
}

/** Meldt een fout die de app zelf opving (bv. in het foutscherm). Zonder monitoring alleen in de console. */
export function reportError(error: unknown, context?: Record<string, unknown>): void {
  console.error(error);
  sdk?.then((S) => S?.captureException(error, context ? { extra: context } : undefined));
}
