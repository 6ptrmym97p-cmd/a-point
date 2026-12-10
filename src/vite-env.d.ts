/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/vanillajs" />

interface ImportMetaEnv {
  /** Gedeelde catalogus: adres van het Supabase-project, bv. https://abcd.supabase.co. */
  readonly VITE_SUPABASE_URL?: string;
  /** Gedeelde catalogus: de openbare sleutel (anon of publishable) van dat project. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** 'lokaal': gedeelde catalogus in deze browser proberen, alleen met `npm run dev`. */
  readonly VITE_COMMUNITY?: string;
  /** Foutmonitoring: de DSN van een Sentry-project (of GlitchTip). Leeg = uit. */
  readonly VITE_SENTRY_DSN?: string;
  /** Waar mensen je bereiken, bv. de issues van de repository of een mailto:-link. Leeg = geen contactregel. */
  readonly VITE_CONTACT_URL?: string;
}

/** Uit package.json, bij het bouwen ingevuld (vite.config.ts). */
declare const __APP_VERSION__: string;
/** Korte commit-hash van de build, of 'lokaal'. */
declare const __APP_COMMIT__: string;
