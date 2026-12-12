import type { MakerKind, MilkAnimal, Rind, Style } from '../../db/types';
import { t } from '../../i18n';
import { normalizeKind } from '../kind';
import { milkLabel, rindLabel, styleLabel } from '../labels';
import { KIND_LABEL, makerById } from '../makers';

export const FIELD_LABEL: Record<string, string> = {
  get name() { return t('Naam'); },
  get makerId() { return t('Maker'); },
  get kind() { return t('Soort huis'); },
  get place() { return t('Plaats'); },
  get region() { return t('Streek of provincie'); },
  get country() { return t('Land'); },
  get web() { return t('Website'); },
  get milkAnimal() { return t('Melk'); },
  get style() { return t('Soort kaas'); },
  get rind() { return t('Korst'); },
  get raw() { return t('Rauwe melk'); },
  get pdo() { return t('Beschermde naam (BOB/AOP)'); },
  get isGouda() { return t('Goudse kaas'); },
  get soort() { return t('Versie van'); },
};

/** Een veldwaarde zoals een mens hem leest. */
export function showValue(field: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return t('leeg');
  if (typeof v === 'boolean') return v ? t('ja') : t('nee');
  if (field === 'milkAnimal') return milkLabel(v as MilkAnimal) ?? String(v);
  if (field === 'style') {
    // Een oud voorstel kan nog 'witte korst' of 'gewassen korst' als soort hebben.
    const k = normalizeKind<{ style?: unknown; rind?: unknown }>({ style: v });
    const rind = rindLabel(k.rind as Rind | undefined);
    return (styleLabel(k.style as Style) ?? String(v)) + (rind ? `, ${rind.toLowerCase()}` : '');
  }
  if (field === 'rind') return rindLabel(v as Rind) ?? String(v);
  if (field === 'kind') return KIND_LABEL[v as MakerKind] ?? String(v);
  if (field === 'country') return t(String(v));
  if (field === 'makerId') return makerById(String(v))?.name ?? (String(v).startsWith('c:') ? t('nieuwe maker (wacht ook op nakijken)') : String(v));
  return String(v);
}
