import { describe, expect, it } from 'vitest';
import { RIPENESS_CLASSES } from '../config/ripeness';
import { PAIRINGS, PROFILE_AXES, TAG_GROUPS, TEXTURES } from '../lib/labels';
import en from './en';

/**
 * Het Engelse woordenboek is compleet: elke tekst in t('…') of tn(n, '…', '…') in de code, elk woord dat als data bewaard
 * wordt (smaaknoten, landen) en elke melding uit de database heeft een vertaling, met dezelfde {plekken}.
 */
const SOURCES = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.ts', '!./**'], { query: '?raw', import: 'default', eager: true });
const DATA = import.meta.glob<unknown>(['../data/*.json', '!../data/*details*.json'], { import: 'default', eager: true });
const MIGRATIONS = import.meta.glob<string>('../../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true });

const STR = String.raw`'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"`;
const unquote = (m: RegExpMatchArray, i: number) => (m[i] ?? m[i + 1]).replace(/\\(.)/g, '$1');

/** Letterlijke sleutels uit de code, met waar ze staan. */
function codeKeys(): Map<string, string> {
  const keys = new Map<string, string>();
  const one = new RegExp(String.raw`\bt\(\s*(?:${STR})`, 'g');
  const two = new RegExp(String.raw`\btn\(\s*[^,]+,\s*(?:${STR})\s*,\s*(?:${STR})`, 'g');
  for (const [where, src] of Object.entries(SOURCES)) {
    for (const m of src.matchAll(one)) keys.set(unquote(m, 1), where);
    for (const m of src.matchAll(two)) {
      keys.set(unquote(m, 1), where);
      keys.set(unquote(m, 3), where);
    }
  }
  return keys;
}

/** Alle landen in de catalogus en de makerslijsten. */
function countries(): string[] {
  const out = new Set<string>();
  for (const data of Object.values(DATA)) {
    const rows = Array.isArray(data) ? data : Object.values(data as object);
    for (const r of rows) if (r && typeof r === 'object' && typeof (r as { country?: unknown }).country === 'string') out.add((r as { country: string }).country);
  }
  return [...out];
}

/** Meldingen die de database zelf geeft (raise exception), die de app vertaalt. */
function databaseMessages(): string[] {
  return Object.values(MIGRATIONS).flatMap((sql) => [...sql.matchAll(/raise exception '([^']+)'/g)].map((m) => m[1]));
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('Engels woordenboek', () => {
  it('elke tekst uit de code heeft een vertaling', () => {
    const keys = codeKeys();
    expect(keys.size, 'de zoeker vindt de teksten').toBeGreaterThan(500);
    const missing = [...keys].filter(([k]) => !(k in en)).map(([k, where]) => `${where}: ${k}`);
    expect(missing).toEqual([]);
  });

  it('elk woord dat als data bewaard wordt heeft een vertaling', () => {
    const words = [
      ...TAG_GROUPS.flatMap((g) => [g.name, ...g.tags]),
      ...TEXTURES,
      ...PAIRINGS,
      ...PROFILE_AXES.flatMap((a) => [a.left, a.right]),
      ...RIPENESS_CLASSES.map((c) => c.label),
      ...countries(),
      ...databaseMessages(),
    ];
    expect(words.filter((w) => !(w in en))).toEqual([]);
  });

  it('vertalingen houden dezelfde {plekken}', () => {
    const wrong = Object.entries(en)
      .filter(([k, v]) => placeholders(k).join() !== placeholders(v).join())
      .map(([k, v]) => `${k} → ${v}`);
    expect(wrong).toEqual([]);
  });
});
