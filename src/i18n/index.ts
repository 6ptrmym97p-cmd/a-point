/**
 * Vertalen. Teksten staan in de code in het Nederlands; t('…') zoekt de vertaling op in het woordenboek van de gekozen
 * taal (bv. ./en.ts) en valt terug op het Nederlands. Namen van kazen, makers en kaasboeren vertalen we niet.
 *
 * Een andere taal laadt main.tsx vóór de eerste weergave; daarom nooit t() aanroepen buiten een component of functie
 * (een constante bovenin een bestand zou al vóór het laden worden uitgerekend). Wisselen herlaadt de pagina.
 */
export const LANGS = [
  { code: 'nl', label: 'Nederlands' },
  { code: 'en', label: 'English' },
] as const;
export type Lang = (typeof LANGS)[number]['code'];

const KEY = 'a-point:taal';

function stored(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    return LANGS.some((l) => l.code === v) ? (v as Lang) : 'nl';
  } catch {
    return 'nl';
  }
}

export const lang: Lang = typeof localStorage === 'undefined' ? 'nl' : stored();
/** Voor datums en getallen. */
export const locale = lang === 'en' ? 'en-GB' : 'nl-NL';

let dict: Record<string, string> = {};

/** Het woordenboek van de gekozen taal laden (het Nederlands heeft er geen nodig). */
export async function loadLanguage(): Promise<void> {
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  if (lang === 'en') dict = (await import('./en')).default;
}

/** Vertaal een Nederlandse tekst; {naam} wordt vervangen door vars.naam. */
export function t(nl: string, vars?: Record<string, string | number>): string {
  const s = dict[nl] ?? nl;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? fmt(vars[k]) : m)) : s;
}

/** Enkelvoud of meervoud: tn(n, '{n} kaas', '{n} kazen'). */
export function tn(n: number, one: string, many: string, vars?: Record<string, string | number>): string {
  return t(n === 1 ? one : many, { n, ...vars });
}

const fmt = (v: string | number) => (typeof v === 'number' ? v.toLocaleString(locale) : v);

export function setLang(l: Lang): void {
  if (l === lang) return;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    // Privémodus zonder opslag: dan alleen voor nu.
  }
  location.reload();
}
