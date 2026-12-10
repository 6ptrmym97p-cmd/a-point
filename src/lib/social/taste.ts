import type { Review } from './api';

export interface Counted {
  label: string;
  count: number;
}

export interface TasteSummary {
  /** Smaaknoten die proevers het vaakst noemen. */
  tags: Counted[];
  /** Wat ze erbij aten. */
  pairing: Counted[];
  /** Wat ze erbij dronken. */
  drink: Counted[];
}

/** Telt hoofdletter-ongevoelig, maar toont de schrijfwijze die het vaakst voorkomt. */
function top(values: string[], max: number, min: number): Counted[] {
  const groups = new Map<string, { count: number; forms: Map<string, number> }>();
  for (const raw of values) {
    const v = raw.trim();
    if (!v) continue;
    const key = v.toLocaleLowerCase('nl-NL');
    const g = groups.get(key) ?? { count: 0, forms: new Map() };
    g.count += 1;
    g.forms.set(v, (g.forms.get(v) ?? 0) + 1);
    groups.set(key, g);
  }
  return [...groups.values()]
    .filter((g) => g.count >= min)
    .map((g) => ({ label: [...g.forms.entries()].sort((a, b) => b[1] - a[1])[0][0], count: g.count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'nl'))
    .slice(0, max);
}

/**
 * Wat proevers samen proeven, zoals de smaakkenmerken bij een wijn op Vivino: de smaaknoten, gerechten en drankjes die
 * in de recensies het vaakst terugkomen. Iets telt pas mee als twee proevers het noemden (bij één recensie: één).
 */
export function tasteSummary(reviews: Pick<Review, 'tags' | 'pairing' | 'drink' | 'userId'>[]): TasteSummary {
  // Eén proever die dezelfde kaas vaker proefde, telt per woord één keer.
  const perUser = <T,>(pick: (r: (typeof reviews)[number]) => T[]) => {
    const seen = new Set<string>();
    const out: T[] = [];
    for (const r of reviews)
      for (const v of pick(r)) {
        const k = `${r.userId}\u0000${String(v).trim().toLocaleLowerCase('nl-NL')}`;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(v);
      }
    return out;
  };
  const min = reviews.length > 1 ? 2 : 1;
  return {
    tags: top(perUser((r) => r.tags), 8, min),
    pairing: top(perUser((r) => r.pairing), 4, min),
    drink: top(perUser((r) => (r.drink ? [r.drink] : [])), 3, min),
  };
}
