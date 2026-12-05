/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Gedeelde catalogus: adres van het Supabase-project, bv. https://abcd.supabase.co. */
  readonly VITE_SUPABASE_URL?: string;
  /** Gedeelde catalogus: de openbare sleutel (anon of publishable) van dat project. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** 'lokaal': gedeelde catalogus in deze browser proberen, alleen met `npm run dev`. */
  readonly VITE_COMMUNITY?: string;
}
