import { describe, expect, it } from 'vitest';
import { normalizeKind } from './kind';

describe('oude soorten', () => {
  it('witte en gewassen korst worden zachte kaas met die korst', () => {
    expect(normalizeKind({ name: 'Brie', style: 'witte-korst' })).toEqual({ name: 'Brie', style: 'zacht', rind: 'witte-schimmel' });
    expect(normalizeKind({ name: 'Époisses', style: 'gewassen-korst' })).toEqual({ name: 'Époisses', style: 'zacht', rind: 'gewassen' });
  });

  it('een korst die er al staat blijft, en nieuwe soorten blijven zoals ze zijn', () => {
    expect(normalizeKind({ style: 'witte-korst', rind: 'natuurlijk' })).toEqual({ style: 'zacht', rind: 'natuurlijk' });
    const comte = { style: 'hard', rind: 'natuurlijk' };
    expect(normalizeKind(comte)).toBe(comte);
    expect(normalizeKind(undefined as unknown as { style?: string })).toBeUndefined();
  });
});
