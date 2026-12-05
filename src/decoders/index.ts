import type { DateStr } from '../db/types';

/**
 * Kaasmerkcode → productiedatum, per maker.
 * Er is geen openbare standaard; voeg alleen een decoder toe voor een patroon dat je zelf hebt
 * vastgesteld (bv. bij je kaasboer nagevraagd). Er staan bewust nog geen decoders in.
 */
export interface KaasmerkDecoder {
  /** Herkenbare naam, bv. de boerderij. */
  name: string;
  /** Hoort deze code bij deze maker? */
  matches(code: string): boolean;
  /** Productiedatum, of undefined als de code niet te lezen is. */
  decode(code: string): DateStr | undefined;
}

export const DECODERS: KaasmerkDecoder[] = [];

export function decodeKaasmerk(code: string): { date: DateStr; decoder: string } | undefined {
  const clean = code.trim().toUpperCase();
  for (const d of DECODERS) {
    if (!d.matches(clean)) continue;
    const date = d.decode(clean);
    if (date) return { date, decoder: d.name };
  }
  return undefined;
}
