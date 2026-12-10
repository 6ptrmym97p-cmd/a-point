import { beforeEach, describe, expect, it } from 'vitest';
import { A, ANON, as, freshDatabase, pg } from './pg';

beforeEach(freshDatabase);

const propose = (user: string | null) =>
  as<{ status: string }>(user, `insert into contributions (kind, data) values ('cheese', '{"name":"Boeren-Leidse"}') returning status`);

describe('voorstellen alleen met een echt account', () => {
  it('ingelogd met Google: het voorstel wacht op nakijken', async () => {
    expect(await propose(A)).toEqual([{ status: 'pending' }]);
  });

  it('een anoniem account of een bezoeker zonder inlog stelt niets voor', async () => {
    await expect(propose(ANON)).rejects.toThrow('Log in met Google om iets voor te stellen');
    await expect(propose(null)).rejects.toThrow(/permission denied/);
  });
});

describe('triggerfuncties', () => {
  it('zijn niet via de API aan te roepen, en werken als trigger gewoon', async () => {
    const open = (
      await pg.query<{ name: string }>(`
        select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
          and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`)
    ).rows;
    expect(open).toEqual([]);
    // De trigger vult de auteur in, ook nu de gebruiker de functie zelf niet mag aanroepen.
    await propose(A);
    const [row] = (await pg.query<{ created_by: string }>(`select created_by from contributions`)).rows;
    expect(row.created_by).toBe(A);
  });
});
