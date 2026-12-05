import type { StatedAge } from '../db/types';

/**
 * Nederlandse rijpingsklassen voor Goudse kaas en boerenkaas: de minimale leeftijd per klasse.
 * Dit zijn de gangbare grenzen; ze zijn nog niet tegen de officiële tekst (COKZ / Regeling
 * dierlijke producten) gecontroleerd. Pas ze hier aan, alleen hier.
 */
export const RIPENESS_CLASSES: { label: string; min: StatedAge }[] = [
  { label: 'jong', min: { value: 4, unit: 'weken' } },
  { label: 'jong belegen', min: { value: 8, unit: 'weken' } },
  { label: 'belegen', min: { value: 16, unit: 'weken' } },
  { label: 'extra belegen', min: { value: 7, unit: 'maanden' } },
  { label: 'oud', min: { value: 10, unit: 'maanden' } },
  { label: 'overjarig', min: { value: 12, unit: 'maanden' } },
];
