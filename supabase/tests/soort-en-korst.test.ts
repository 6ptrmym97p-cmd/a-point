/** Soort en korst in voorstellen voor de gedeelde catalogus (20261212000000_soort_en_korst.sql). */
import { beforeEach, describe, expect, it } from 'vitest';
import { A, as, freshDatabase } from './pg';

const propose = (data: object, kind = 'cheese') =>
  as<{ id: string }>(A, `insert into contributions (kind, data) values ($1, $2) returning id`, [kind, JSON.stringify(data)]);

beforeEach(freshDatabase);

describe('soort en korst', () => {
  it('neemt de nieuwe soorten en korsten aan', async () => {
    expect(await propose({ name: 'Taleggio', style: 'zacht', rind: 'gewassen' })).toHaveLength(1);
    expect(await propose({ name: 'Halloumi', style: 'pekel', rind: 'geen' })).toHaveLength(1);
    expect(await propose({ name: 'Mozzarella', style: 'pasta-filata' })).toHaveLength(1);
  });

  it('oude voorstellen met witte of gewassen korst als soort blijven geldig', async () => {
    expect(await propose({ name: 'Chaource', style: 'witte-korst' })).toHaveLength(1);
  });

  it('weigert onbekende waarden, en een korst bij een maker', async () => {
    await expect(propose({ name: 'Kaas', rind: 'plastic' })).rejects.toThrow(/contribution_valid/);
    await expect(propose({ name: 'Kaas', style: 'smeuig' })).rejects.toThrow(/contribution_valid/);
    await expect(propose({ name: 'Huis', rind: 'geen' }, 'maker')).rejects.toThrow(/contribution_valid/);
  });
});
