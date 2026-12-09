import type { MakerKind, MilkAnimal, Style } from '../../db/types';
import { milkLabel, styleLabel } from '../labels';
import { KIND_LABEL, makerById } from '../makers';

export const FIELD_LABEL: Record<string, string> = {
  name: 'Naam',
  makerId: 'Maker',
  kind: 'Soort huis',
  place: 'Plaats',
  region: 'Streek of provincie',
  country: 'Land',
  web: 'Website',
  milkAnimal: 'Melk',
  style: 'Soort kaas',
  raw: 'Rauwe melk',
  pdo: 'Beschermde naam (BOB/AOP)',
  isGouda: 'Goudse kaas',
  soort: 'Versie van',
};

/** Een veldwaarde zoals een mens hem leest. */
export function showValue(field: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return 'leeg';
  if (typeof v === 'boolean') return v ? 'ja' : 'nee';
  if (field === 'milkAnimal') return milkLabel(v as MilkAnimal) ?? String(v);
  if (field === 'style') return styleLabel(v as Style) ?? String(v);
  if (field === 'kind') return KIND_LABEL[v as MakerKind] ?? String(v);
  if (field === 'makerId') return makerById(String(v))?.name ?? (String(v).startsWith('c:') ? 'nieuwe maker (wacht ook op nakijken)' : String(v));
  return String(v);
}
