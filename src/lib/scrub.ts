/**
 * Haalt persoonlijke inhoud uit adressen voordat een foutmelding de app verlaat:
 * de inhoud van een stinkertje (?d=…), inlogsleutels (#access_token=…) en andere zoekparameters.
 * Alleen het pad blijft over, zoals #/kaas/123.
 */
export function scrubUrl(url: string): string {
  return url
    .replace(/(access_token|refresh_token|token|code)=[^&#\s]*/gi, '$1=…')
    .replace(/\?[^#\s]*/g, (q) => (q.length > 1 ? '?…' : q));
}
