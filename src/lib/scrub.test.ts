import { describe, expect, it } from 'vitest';
import { scrubUrl } from './scrub';

describe('scrubUrl', () => {
  it('haalt de inhoud van een stinkertje weg', () => {
    expect(scrubUrl('https://x.nl/a-point/#/stinkertje?d=eyJ2IjoxLCJuIjoiQ29tdMOpIn0')).toBe('https://x.nl/a-point/#/stinkertje?…');
  });
  it('haalt inlogsleutels weg', () => {
    const out = scrubUrl('https://x.nl/#access_token=abc.def&refresh_token=xyz&expires_in=3600');
    expect(out).not.toContain('abc.def');
    expect(out).not.toContain('xyz');
  });
  it('laat gewone paden staan', () => {
    expect(scrubUrl('https://x.nl/a-point/#/kaas/123')).toBe('https://x.nl/a-point/#/kaas/123');
  });
});
