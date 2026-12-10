import { describe, expect, it } from 'vitest';
import pkg from '../../package.json';
import { CHANGELOG, compareVersions, unseenReleases } from './version';

describe('versies', () => {
  it('vergelijkt per onderdeel, niet als tekst', () => {
    expect(compareVersions('0.10.0', '0.9.0')).toBe(1);
    expect(compareVersions('1.0.0', '1.0')).toBe(0);
    expect(compareVersions('0.8.1', '0.9.0')).toBe(-1);
  });

  it('toont alleen wat nieuw is sinds de laatst geziene versie', () => {
    const log = [
      { version: '0.10.0', date: '', items: ['c'] },
      { version: '0.9.0', date: '', items: ['b'] },
      { version: '0.8.0', date: '', items: ['a'] },
    ];
    expect(unseenReleases('0.8.0', '0.10.0', log).map((r) => r.version)).toEqual(['0.10.0', '0.9.0']);
    expect(unseenReleases('0.10.0', '0.10.0', log)).toEqual([]);
    // Een versie die nog niet uit is (alvast in de lijst gezet) telt niet mee.
    expect(unseenReleases('0.8.0', '0.9.0', log).map((r) => r.version)).toEqual(['0.9.0']);
  });

  it('de bovenste versie in de wijzigingen is die uit package.json', () => {
    expect(CHANGELOG[0].version).toBe(pkg.version);
  });

  it('elke versie heeft evenveel Engelse als Nederlandse punten', () => {
    for (const r of CHANGELOG) expect(r.en?.length, r.version).toBe(r.items.length);
  });
});
