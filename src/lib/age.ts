import { RIPENESS_CLASSES } from '../config/ripeness';
import type { AgeUnit, DateStr, Purchase, StatedAge } from '../db/types';
import { t, tn } from '../i18n';

/** Gemiddelde lengtes, zodat "18 maanden" altijd hetzelfde aantal dagen is. */
export const UNIT_DAYS: Record<AgeUnit, number> = {
  dagen: 1,
  weken: 7,
  maanden: 30.4375,
  jaren: 365.25,
};

export function toDays(a: StatedAge): number {
  return Math.round(a.value * UNIT_DAYS[a.unit]);
}

function parse(d: DateStr): number {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
}

/** Aantal dagen van `from` tot `to` (negatief als `to` eerder is). */
export function daysBetween(from: DateStr, to: DateStr): number {
  return Math.round((parse(to) - parse(from)) / 86_400_000);
}

export interface Age {
  days: number;
  /** true: berekend uit de productiedatum. false: afgeleid uit de opgegeven leeftijd. */
  exact: boolean;
}

/**
 * Leeftijd van de kaas op `eaten`:
 * - met productiedatum: gegeten − productiedatum (exact);
 * - anders: opgegeven leeftijd + dagen tussen aankoop en eten (afgeleid).
 */
export function ageOn(p: Pick<Purchase, 'date' | 'statedAge' | 'productionDate'>, eaten: DateStr): Age | undefined {
  if (p.productionDate) return { days: daysBetween(p.productionDate, eaten), exact: true };
  if (p.statedAge && p.statedAge.value > 0) return { days: toDays(p.statedAge) + daysBetween(p.date, eaten), exact: false };
  return undefined;
}

/** Onder de 10 weken in weken (of dagen), daarna in maanden. */
export function formatAge(days: number): string {
  if (days < 0) return t('nog niet gemaakt?');
  if (days < 14) return tn(days, '{n} dag', '{n} dagen');
  if (days < 70) return t('{n} weken', { n: Math.round(days / 7) });
  return tn(Math.round(days / UNIT_DAYS.maanden), '{n} maand', '{n} maanden');
}

export function formatStatedAge(a: StatedAge): string {
  const forms: Record<AgeUnit, [string, string]> = {
    dagen: ['{n} dag', '{n} dagen'],
    weken: ['{n} week', '{n} weken'],
    maanden: ['{n} maand', '{n} maanden'],
    jaren: ['{n} jaar', '{n} jaren'],
  };
  return tn(a.value, ...forms[a.unit]);
}

/** Hoogste klasse waarvan de minimumleeftijd is bereikt; undefined als hij jonger is dan "jong". */
export function ripenessClass(days: number): string | undefined {
  let label: string | undefined;
  for (const c of RIPENESS_CLASSES) if (days >= toDays(c.min)) label = c.label;
  return label && t(label);
}

/** Leeftijdsgroepen voor filters en statistieken. */
export const AGE_GROUPS: { key: string; label: string; maxDays: number }[] = [
  { key: 'lt2', get label() { return t('< 2 mnd'); }, maxDays: 61 },
  { key: '2-6', get label() { return t('2–6 mnd'); }, maxDays: 183 },
  { key: '6-12', get label() { return t('6–12 mnd'); }, maxDays: 365 },
  { key: '12-24', get label() { return t('1–2 jaar'); }, maxDays: 730 },
  { key: 'gt24', get label() { return t('> 2 jaar'); }, maxDays: Infinity },
];

export function ageGroup(days: number): string {
  return AGE_GROUPS.find((g) => days < g.maxDays)!.key;
}

/** Stappen voor de leeftijdsslider: per week tot 12 weken, per maand tot 2 jaar, daarna grover tot 5 jaar. */
export const AGE_STOPS: StatedAge[] = [
  ...Array.from({ length: 12 }, (_, i) => ({ value: i + 1, unit: 'weken' as const })),
  ...Array.from({ length: 22 }, (_, i) => ({ value: i + 3, unit: 'maanden' as const })),
  ...[27, 30, 33, 36, 42, 48, 54, 60].map((value) => ({ value, unit: 'maanden' as const })),
];

/** Index van de stap die het dichtst bij deze leeftijd ligt. */
export function nearestStop(a: StatedAge): number {
  const days = toDays(a);
  let best = 0;
  AGE_STOPS.forEach((s, i) => {
    if (Math.abs(toDays(s) - days) < Math.abs(toDays(AGE_STOPS[best]) - days)) best = i;
  });
  return best;
}
