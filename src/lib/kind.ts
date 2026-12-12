import type { LegacyStyle, Rind, Style } from '../db/types';

const LEGACY: Record<LegacyStyle, [Style, Rind]> = {
  'witte-korst': ['zacht', 'witte-schimmel'],
  'gewassen-korst': ['zacht', 'gewassen'],
};

/**
 * Oude soorten (witte korst, gewassen korst) worden zachte kaas met die korst. Geldt voor alles wat van vóór versie 0.15
 * kan komen: je eigen kazen, de gedeelde catalogus en Stinkertje-links.
 */
export function normalizeKind<T extends { style?: unknown; rind?: unknown }>(x: T): T {
  // Dexie roept de leeshaak ook aan voor een item dat niet bestaat.
  const old = x && LEGACY[x.style as LegacyStyle];
  if (!old) return x;
  return { ...x, style: old[0], rind: x.rind ?? old[1] };
}
