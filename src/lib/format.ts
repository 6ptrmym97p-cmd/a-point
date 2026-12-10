import type { DateStr } from '../db/types';
import { locale, tn } from '../i18n';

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
  return new Date(y, m - 1, day).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRating(r: number): string {
  return r.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function formatEuro(n: number): string {
  return n.toLocaleString(locale, { style: 'currency', currency: 'EUR' });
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
  return tn(n, '{n} recensie', '{n} recensies');
}

export function followerCount(n: number): string {
  return tn(n, '{n} volger', '{n} volgers');
}

/** '1 kaas', '3.065 kazen'. */
export function cheeseCount(n: number): string {
  return tn(n, '{n} kaas', '{n} kazen');
}

/** "5 minuten geleden", "gisteren"; na een week de datum. */
export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (s < 60) return rtf.format(0, 'second');
  if (s < 3600) return rtf.format(-Math.floor(s / 60), 'minute');
  if (s < 86400) return rtf.format(-Math.floor(s / 3600), 'hour');
  if (s < 7 * 86400) return rtf.format(-Math.floor(s / 86400), 'day');
  return formatDate(toDateStr(new Date(iso)));
}
