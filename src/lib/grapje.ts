import { useState } from 'react';
import { GRAPJES, type Plek } from '../content/grapjes';
import { lang } from '../i18n';

/** Een willekeurig grapje voor deze plek in de taal van de app, of niets als er in die taal geen is. */
export function grapje(plek: Plek, random: () => number = Math.random): string | undefined {
  const keuze = GRAPJES[plek].map((g) => (lang === 'en' ? g.en : g.nl)?.trim()).filter((s): s is string => !!s);
  return keuze.length ? keuze[Math.floor(random() * keuze.length)] : undefined;
}

/** Hetzelfde grapje zolang het scherm open is, niet bij elke verandering een nieuw. */
export function useGrapje(plek: Plek): string | undefined {
  return useState(() => grapje(plek))[0];
}
