import type { DateStr } from '../db/types';

export function today(): DateStr {
  return toDateStr(new Date());
}

export function toDateStr(d: Date): DateStr {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function formatDate(d?: DateStr): string {
  if (!d) return '';
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString('nl-NL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRating(r: number): string {
  return r.toLocaleString('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function formatEuro(n: number): string {
  return n.toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' });
}

export function average(nums: number[]): number | undefined {
  if (!nums.length) return undefined;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

const collator = new Intl.Collator('nl');
/** Alfabetisch op z'n Nederlands; veel sneller dan localeCompare(…, 'nl') bij het sorteren van de hele catalogus. */
export const compareNl = (a: string, b: string): number => collator.compare(a, b);

/** '1 recensie', '12 recensies'. */
export function reviewCount(n: number): string {
  return `${n.toLocaleString('nl-NL')} ${n === 1 ? 'recensie' : 'recensies'}`;
}

export function followerCount(n: number): string {
  return `${n.toLocaleString('nl-NL')} ${n === 1 ? 'volger' : 'volgers'}`;
}
