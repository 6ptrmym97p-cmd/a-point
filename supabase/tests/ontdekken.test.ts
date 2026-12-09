/**
 * Ontdekken: de nieuwste recensies van iedereen, de sterren per kaas en proosten op een recensie. In een echte
 * Postgres (PGlite) met de rollen en het token zoals Supabase ze heeft (zie pg.ts).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { A, ADMIN, ANON, as, B, C, freshDatabase, profile, share } from './pg';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

interface Review {
  id: string;
  author: string;
  authorCount: number;
  cheeseKey: string;
}

const recent = async (user: string | null, before?: string, limit?: number) =>
  (await as<{ r: Review[] }>(user, `select recent_reviews($1, $2) as r`, [before ?? null, limit ?? null]))[0].r;
const ratings = async (user: string | null) => (await as<{ r: Record<string, [number, number, number]> }>(user, `select cheese_ratings() as r`))[0].r;
const counts = async (user: string | null, ids: string[]) =>
  (await as<{ r: Record<string, [number, boolean]> }>(user, `select cheer_counts($1::uuid[]) as r`, [ids]))[0].r;
const cheer = (user: string, review: string) => as(user, `insert into review_cheers (review_id) values ($1)`, [review]);
const uncheer = (user: string, review: string) => as(user, `delete from review_cheers where review_id = $1 returning review_id`, [review]);
const hide = (review: string) => as(ADMIN, `update reviews set hidden = true where id = $1`, [review]);

beforeEach(async () => {
  await freshDatabase();
  await profile(A, 'Annemarie');
  await profile(B, 'Bert');
  await profile(C, 'Cees');
});

describe('nieuwste recensies van iedereen', () => {
  it('iedereen leest ze, ook zonder inlog, nieuwste eerst, met naam en aantal van de proever', async () => {
    await share(A, id(1), { cheese_key: 'comte', rating: 4 });
    await share(B, id(2), { cheese_key: 'brie-de-meaux', cheese_name: 'Brie de Meaux', rating: 5 });
    await share(A, id(3), { cheese_key: 'roquefort', cheese_name: 'Roquefort', rating: 3 });
    const list = await recent(null);
    expect(list.map((r) => r.id)).toEqual([id(3), id(2), id(1)]);
    expect(list[0]).toMatchObject({ author: 'Annemarie', authorCount: 2, cheeseKey: 'roquefort' });
  });

  it('verder bladeren met p_before; verborgen recensies staan er niet in, ook niet voor de schrijver', async () => {
    for (let i = 1; i <= 5; i++) await share(A, id(i), { cheese_key: `kaas-${i}` });
    await hide(id(4));
    const first = await recent(A, undefined, 2);
    expect(first.map((r) => r.id)).toEqual([id(5), id(3)]);
    const rest = await as<{ r: Review[] }>(A, `select recent_reviews((select created_at from reviews where id = $1), 10) as r`, [id(3)]);
    expect(rest[0].r.map((r) => r.id)).toEqual([id(2), id(1)]);
  });
});

describe('sterren per kaas', () => {
  it('aantal, gemiddelde en recent per kaas; verborgen telt niet', async () => {
    await share(A, id(1), { cheese_key: 'comte', rating: 4 });
    await share(B, id(2), { cheese_key: 'comte', rating: 5 });
    await share(C, id(3), { cheese_key: 'comte', rating: 1 });
    await share(A, id(4), { cheese_key: 'roquefort', rating: 3.5 });
    await hide(id(3));
    const r = await ratings(null);
    expect(r.comte[0]).toBe(2);
    expect(Number(r.comte[1])).toBe(4.5);
    expect(r.comte[2]).toBe(2);
    expect(r.roquefort[0]).toBe(1);
    expect(Object.keys(r)).toHaveLength(2);
  });

  it('zonder recensies een leeg object', async () => {
    expect(await ratings(null)).toEqual({});
  });
});

describe('proosten', () => {
  beforeEach(async () => {
    await share(A, id(1));
    await share(B, id(2));
  });

  it('proosten en weer intrekken; anderen zien hoeveel, jij ziet ook of jij het deed', async () => {
    await cheer(B, id(1));
    await cheer(C, id(1));
    expect(await counts(null, [id(1), id(2)])).toEqual({ [id(1)]: [2, false] });
    expect(await counts(B, [id(1)])).toEqual({ [id(1)]: [2, true] });
    expect(await uncheer(B, id(1))).toHaveLength(1);
    expect(await counts(B, [id(1)])).toEqual({ [id(1)]: [1, false] });
  });

  it('één keer per recensie, niet op je eigen recensie en niet op een verborgen recensie', async () => {
    await cheer(B, id(1));
    await expect(cheer(B, id(1))).rejects.toThrow(/duplicate key|unique/);
    await expect(cheer(A, id(1))).rejects.toThrow(/eigen recensie/);
    await hide(id(2));
    await expect(cheer(A, id(2))).rejects.toThrow(/bestaat niet/);
  });

  it('zonder inlog, anoniem of zonder weergavenaam proost je niet', async () => {
    await expect(as(null, `insert into review_cheers (review_id) values ($1)`, [id(1)])).rejects.toThrow(/permission denied/);
    await expect(cheer(ANON, id(1))).rejects.toThrow(/Log in met Google|row-level security/);
    await expect(cheer(ADMIN, id(1))).rejects.toThrow(/foreign key|violates/);
  });

  it('wie proostte blijft privé: je leest alleen je eigen proosts en haalt geen andermans proost weg', async () => {
    await cheer(B, id(1));
    await cheer(C, id(1));
    expect(await as(B, `select user_id from review_cheers`)).toEqual([{ user_id: B }]);
    expect(await as(null, `select count(*) from review_cheers`).catch((e: Error) => e.message)).toMatch(/permission denied/);
    expect(await as(A, `delete from review_cheers where review_id = $1 returning user_id`, [id(1)])).toEqual([]);
    expect(await counts(null, [id(1)])).toEqual({ [id(1)]: [2, false] });
  });

  it('weg met de recensie of het account, weg met de proosts', async () => {
    await cheer(B, id(1));
    await cheer(C, id(2));
    await as(A, `delete from reviews where id = $1`, [id(1)]);
    expect(await counts(null, [id(1)])).toEqual({});
    await as(C, `select delete_my_account()`);
    expect(await counts(null, [id(2)])).toEqual({});
  });
});
