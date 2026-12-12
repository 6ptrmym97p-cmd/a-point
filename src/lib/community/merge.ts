import type { CatalogEntry, Maker } from '../../db/types';

/**
 * De gedeelde catalogus: aanvullingen van gebruikers op kazen en makers (supabase/migrations).
 * Dit bestand is puur: het voegt goedgekeurde aanvullingen samen met de ingebouwde catalogus.
 */

export type ContributionKind = 'maker' | 'cheese';
export type ContributionStatus = 'pending' | 'approved' | 'rejected';
export type ContributionData = Record<string, string | boolean | null>;

export interface Contribution {
  id: string;
  kind: ContributionKind;
  /** Leeg: iets nieuws. Anders het id van de kaas of maker die wordt aangevuld. */
  target?: string | null;
  data: ContributionData;
  note?: string | null;
  status: ContributionStatus;
  reviewNote?: string | null;
  createdAt: string;
  reviewedAt?: string | null;
  updatedAt: string;
}

/** Nieuwe kazen en makers uit de gedeelde catalogus krijgen dit voorvoegsel voor hun id. */
export const COMMUNITY_PREFIX = 'c:';
export const isCommunityId = (id?: string) => !!id?.startsWith(COMMUNITY_PREFIX);

const FIELDS: Record<ContributionKind, Record<string, 'string' | 'boolean'>> = {
  maker: { name: 'string', kind: 'string', place: 'string', region: 'string', country: 'string', web: 'string' },
  cheese: {
    name: 'string',
    country: 'string',
    region: 'string',
    milkAnimal: 'string',
    style: 'string',
    rind: 'string',
    pdo: 'boolean',
    isGouda: 'boolean',
    raw: 'boolean',
    makerId: 'string',
    soort: 'string',
  },
};
const ENUMS: Record<string, string[]> = {
  kind: ['boerderij', 'kaasmakerij', 'affineur', 'zuivelbedrijf'],
  milkAnimal: ['koe', 'geit', 'schaap', 'buffel', 'gemengd'],
  style: ['vers', 'zacht', 'halfhard', 'hard', 'blauw', 'pasta-filata', 'pekel', 'wei', 'smelt'],
  rind: ['witte-schimmel', 'gewassen', 'natuurlijk', 'coating', 'geen'],
};
/** Voorstellen van vóór versie 0.15 kenden de zachte kazen alleen naar hun korst. */
const LEGACY_STYLE: Record<string, [string, string]> = {
  'witte-korst': ['zacht', 'witte-schimmel'],
  'gewassen-korst': ['zacht', 'gewassen'],
};

/**
 * Alleen velden die de catalogus kent, met het juiste type en dezelfde grenzen als de database.
 * null (een veld wissen) mag alleen bij een aanvulling op iets bestaands, en nooit voor de naam.
 */
export function cleanData(kind: ContributionKind, data: Record<string, unknown>, allowNull: boolean): ContributionData {
  const out: ContributionData = {};
  for (const [k, raw] of Object.entries(data ?? {})) {
    const type = FIELDS[kind]?.[k];
    if (!type) continue;
    if (raw === null) {
      if (allowNull && k !== 'name') out[k] = null;
      continue;
    }
    if (type === 'boolean') {
      if (typeof raw === 'boolean') out[k] = raw;
      continue;
    }
    if (typeof raw !== 'string') continue;
    const v = raw.trim().replace(/\s+/g, ' ');
    if (!v || v.length > 120) continue;
    if (k === 'style' && LEGACY_STYLE[v]) {
      out.style = LEGACY_STYLE[v][0];
      if (typeof data.rind !== 'string') out.rind = LEGACY_STYLE[v][1];
      continue;
    }
    if (ENUMS[k] && !ENUMS[k].includes(v)) continue;
    if (k === 'web' && !/^https?:\/\/\S+$/.test(v)) continue;
    if ((k === 'makerId' || k === 'soort') && !/^[a-z0-9][a-z0-9:._-]*$/.test(v)) continue;
    if (k === 'name' && v.length < 2) continue;
    out[k] = v;
  }
  return out;
}

/** Wat er verandert ten opzichte van wat er al staat: gewijzigde velden, en null voor wat je leegmaakte. */
export function diffData(before: Record<string, unknown>, after: ContributionData): ContributionData {
  const out: ContributionData = {};
  const keys = new Set([...Object.keys(after)]);
  for (const k of keys) {
    const a = after[k] ?? null;
    const b = (before[k] ?? null) as string | boolean | null;
    if (a === b || (a === false && b === null)) continue;
    out[k] = a;
  }
  return out;
}

function patch<T extends object>(row: T, changes: ContributionData): T {
  const out = { ...row } as Record<string, unknown>;
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === false) delete out[k];
    else out[k] = v;
  }
  return out as T;
}

/**
 * Voegt goedgekeurde aanvullingen samen met de ingebouwde catalogus en makers.
 * Nieuw wordt een kaas of maker met id 'c:<uuid>'; een aanvulling past velden aan, in de volgorde van goedkeuren.
 */
export function mergeCommunity(
  rows: Contribution[],
  catalog: CatalogEntry[],
  makers: Maker[],
): { catalog: CatalogEntry[]; makers: Maker[] } {
  const ordered = rows
    .filter((r) => r.status === 'approved')
    .sort((a, b) => (a.reviewedAt ?? a.updatedAt).localeCompare(b.reviewedAt ?? b.updatedAt));
  const newMakers: Maker[] = [];
  const newCheeses: CatalogEntry[] = [];
  const changes: Record<ContributionKind, Map<string, ContributionData>> = { maker: new Map(), cheese: new Map() };

  for (const r of ordered) {
    if (!r.target) {
      const data = cleanData(r.kind, r.data, false);
      if (typeof data.name !== 'string') continue;
      const id = COMMUNITY_PREFIX + r.id;
      if (r.kind === 'maker') newMakers.push({ ...(data as unknown as Maker), id, src: 'gemeenschap' });
      else newCheeses.push(patch({ id, name: data.name, community: 'nieuw' } as CatalogEntry, data));
    } else {
      const data = cleanData(r.kind, r.data, true);
      const map = changes[r.kind];
      map.set(r.target, { ...(map.get(r.target) ?? {}), ...data });
    }
  }

  const allMakers = [...makers, ...newMakers].map((m) => {
    const c = changes.maker.get(m.id);
    return c ? { ...patch(m, c), aangevuld: true } : m;
  });
  const allCheeses = [...catalog, ...newCheeses].map((e) => {
    const c = changes.cheese.get(e.id);
    return c ? { ...patch(e, c), community: e.community ?? ('aangevuld' as const) } : e;
  });
  return { catalog: allCheeses, makers: allMakers };
}
