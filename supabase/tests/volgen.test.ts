/**
 * Volgen: proevers volgen elkaar, de tab Volgend, zoeken en de lijsten van volgers. In een echte Postgres
 * (PGlite) met de rollen en het token zoals Supabase ze heeft (zie pg.ts).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { A, ADMIN, ANON, as, B, C, freshDatabase, pg, profile, share } from './pg';

const follow = (user: string, who: string) => as(user, `insert into follows (followee) values ($1) on conflict do nothing`, [who]);
const unfollow = (user: string, who: string) => as(user, `delete from follows where follower = $1 and followee = $2`, [user, who]);

interface Person {
  userId: string;
  name: string;
  count: number;
  followers: number;
  followedByMe: boolean;
}
interface Feed {
  following: number;
  reviews: { id: string; author: string; authorCount: number; cheeseName: string; createdAt: string }[];
}

const feed = async (user: string | null, before?: string, limit?: number) =>
  (await as<{ r: Feed }>(user, `select follow_feed($1, $2) as r`, [before ?? null, limit ?? null]))[0].r;
const find = async (user: string | null, q?: string, offset = 0) =>
  (await as<{ r: Person[] }>(user, `select find_reviewers($1, $2) as r`, [q ?? null, offset]))[0].r;
const list = async (user: string | null, of: string, kind: 'volgers' | 'volgend') =>
  (await as<{ r: Person[] }>(user, `select follow_list($1, $2) as r`, [of, kind]))[0].r;
const reviewer = async (user: string | null, of: string) =>
  (await as<{ r: { followers: number; following: number; followedByMe: boolean } }>(user, `select reviewer($1) as r`, [of]))[0].r;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

beforeEach(async () => {
  await freshDatabase();
  await profile(A, 'Annemarie');
  await profile(B, 'Bert');
  await profile(C, 'Cees');
});

describe('volgen', () => {
  it('je volgt iemand en ontvolgt weer; nogmaals volgen is geen fout', async () => {
    await follow(A, B);
    await follow(A, B);
    expect(await reviewer(null, B)).toMatchObject({ followers: 1, following: 0, followedByMe: false });
    expect(await reviewer(A, B)).toMatchObject({ followedByMe: true });
    expect(await reviewer(null, A)).toMatchObject({ followers: 0, following: 1 });
    await unfollow(A, B);
    expect(await reviewer(A, B)).toMatchObject({ followers: 0, followedByMe: false });
  });

  it('niemand volgt namens een ander of haalt andermans volgen weg', async () => {
    await expect(as(A, `insert into follows (follower, followee) values ($1, $2)`, [B, C])).rejects.toThrow(/permission denied/);
    await follow(B, C);
    expect(await as(A, `delete from follows where follower = $1 returning followee`, [B])).toEqual([]);
    expect(await reviewer(null, C)).toMatchObject({ followers: 1 });
  });

  it('jezelf volgen kan niet', async () => {
    await expect(follow(A, A)).rejects.toThrow(/follow_self|violates check/);
  });

  it('zonder inlog, anoniem of zonder weergavenaam volg je niemand', async () => {
    await expect(as(null, `insert into follows (followee) values ($1)`, [A])).rejects.toThrow(/permission denied/);
    await expect(follow(ANON, A)).rejects.toThrow(/Log in met Google|row-level security/);
    await expect(follow(ADMIN, A)).rejects.toThrow(/foreign key|violates/);
  });

  it('hooguit 200 keer volgen per dag', async () => {
    // Nep-profielen rechtstreeks in de database, zodat er genoeg proevers zijn om te volgen.
    const many = Array.from({ length: 201 }, (_, i) => id(1000 + i));
    await pg.exec(`
      insert into auth.users select x::uuid, null from unnest(array['${many.join("','")}']) x;
      alter table public.profiles disable trigger profiles_before_write;
      insert into public.profiles (user_id, name) select x::uuid, 'Proever ' || ordinality from unnest(array['${many.join("','")}']) with ordinality x;
      alter table public.profiles enable trigger profiles_before_write;
    `);
    for (const who of many.slice(0, 200)) await follow(A, who);
    await expect(follow(A, many[200])).rejects.toThrow(/heel veel proevers/);
  });

  it('wie wie volgt is openbaar: de lijsten van volgers en van wie iemand volgt', async () => {
    await follow(A, C);
    await follow(B, C);
    await follow(C, A);
    const volgers = await list(null, C, 'volgers');
    expect(volgers.map((p) => p.name).sort()).toEqual(['Annemarie', 'Bert']);
    expect((await list(null, C, 'volgend')).map((p) => p.name)).toEqual(['Annemarie']);
    // Vanuit Bert gezien: of hij die mensen zelf volgt.
    expect((await list(B, A, 'volgend')).map((p) => [p.name, p.followedByMe, p.followers])).toEqual([['Cees', true, 2]]);
  });

  it('een verwijderd account verdwijnt uit alle lijsten', async () => {
    await follow(A, B);
    await follow(B, A);
    await as(B, `select delete_my_account()`);
    expect(await reviewer(null, A)).toMatchObject({ followers: 0, following: 0 });
    expect(await list(null, A, 'volgers')).toEqual([]);
  });
});

describe('de tab Volgend', () => {
  it('nieuwste recensies van wie je volgt, met naam en aantal; niet van anderen en niet van jezelf', async () => {
    await share(A, id(1), { cheese_name: 'Eigen kaas' });
    await share(B, id(2), { cheese_name: 'Beaufort', cheese_key: 'beaufort' });
    await share(B, id(3), { cheese_name: 'Comté' });
    await share(C, id(4), { cheese_name: 'Niet gevolgd' });
    await follow(A, B);
    const f = await feed(A);
    expect(f.following).toBe(1);
    expect(f.reviews.map((r) => [r.cheeseName, r.author, r.authorCount]).sort()).toEqual([
      ['Beaufort', 'Bert', 2],
      ['Comté', 'Bert', 2],
    ]);
  });

  it('nieuwste eerst, en verder bladeren met de tijd van de laatste', async () => {
    await follow(A, B);
    for (let i = 1; i <= 5; i++) {
      await share(B, id(i), { cheese_name: `Kaas ${i}` });
      await pg.query(`update public.reviews set created_at = $1 where id = $2`, [`2026-12-0${i}T12:00:00Z`, id(i)]);
    }
    const first = await feed(A, undefined, 2);
    expect(first.reviews.map((r) => r.cheeseName)).toEqual(['Kaas 5', 'Kaas 4']);
    const next = await feed(A, first.reviews.at(-1)!.createdAt, 2);
    expect(next.reviews.map((r) => r.cheeseName)).toEqual(['Kaas 3', 'Kaas 2']);
  });

  it('verborgen recensies staan er niet in; zonder inlog is de tab leeg', async () => {
    await follow(A, B);
    await share(B, id(1));
    await share(B, id(2), { cheese_key: 'beaufort', cheese_name: 'Beaufort' });
    await as(ADMIN, `update reviews set hidden = true where id = $1`, [id(1)]);
    expect((await feed(A)).reviews.map((r) => r.id)).toEqual([id(2)]);
    expect(await feed(null)).toEqual({ following: 0, reviews: [] });
  });
});

describe('proevers zoeken', () => {
  beforeEach(async () => {
    await share(B, id(1));
    await share(B, id(2), { cheese_key: 'beaufort' });
    await share(C, id(3));
  });

  it('zonder zoekterm: iedereen in de lijst, ook wie nog niets deelde; wie het meest deelde eerst, niet jezelf', async () => {
    await profile(ADMIN, 'Nieuwkomer');
    expect((await find(A)).map((p) => [p.name, p.count])).toEqual([
      ['Bert', 2],
      ['Cees', 1],
      ['Nieuwkomer', 0],
    ]);
    expect((await find(B)).map((p) => p.name)).toEqual(['Cees', 'Annemarie', 'Nieuwkomer']);
  });

  it('per 50 bladeren', async () => {
    const many = Array.from({ length: 60 }, (_, i) => id(2000 + i));
    await pg.exec(`
      insert into auth.users select x::uuid, null from unnest(array['${many.join("','")}']) x;
      alter table public.profiles disable trigger profiles_before_write;
      insert into public.profiles (user_id, name) select x::uuid, 'Proever ' || ordinality from unnest(array['${many.join("','")}']) with ordinality x;
      alter table public.profiles enable trigger profiles_before_write;
    `);
    const first = await find(A);
    const rest = await find(A, undefined, 50);
    expect(first).toHaveLength(50);
    expect(rest).toHaveLength(12);
    expect(new Set([...first, ...rest].map((p) => p.userId)).size).toBe(62);
  });

  it('op naam, hoofdletters maakt niet uit; wie precies zo heet of zo begint komt eerst', async () => {
    await profile(ADMIN, 'Bertus de Kaasboer');
    expect((await find(A, 'bert')).map((p) => p.name)).toEqual(['Bert', 'Bertus de Kaasboer']);
    expect((await find(A, 'kaas')).map((p) => p.name)).toEqual(['Bertus de Kaasboer']);
    expect(await find(A, 'x')).toEqual([]);
  });

  it('% en _ in de zoekterm zijn gewone tekens', async () => {
    expect(await find(A, '%%')).toEqual([]);
    expect(await find(A, '__')).toEqual([]);
  });

  it('laat zien of je iemand al volgt en hoeveel volgers die heeft', async () => {
    await follow(A, C);
    expect(await find(A, 'Cees')).toEqual([{ userId: C, name: 'Cees', count: 1, followers: 1, followedByMe: true }]);
  });
});

describe('niet in de lijst', () => {
  beforeEach(async () => {
    await share(C, id(3));
    await as(C, `update profiles set listed = false where user_id = $1`, [C]);
  });

  it('niet te vinden in de lijst of met zoeken', async () => {
    expect((await find(A)).map((p) => p.name)).toEqual(['Bert']);
    expect(await find(A, 'Cees')).toEqual([]);
  });

  it('niet in andermans lijsten van volgers, wel in je eigen lijsten', async () => {
    await follow(C, A);
    await follow(B, C);
    expect(await list(null, A, 'volgers')).toEqual([]);
    expect((await list(C, C, 'volgend')).map((p) => p.name)).toEqual(['Annemarie']);
    expect((await list(C, C, 'volgers')).map((p) => p.name)).toEqual(['Bert']);
    expect((await list(null, B, 'volgend')).map((p) => p.name)).toEqual([]);
    // Het aantal volgers telt wel iedereen.
    expect(await reviewer(null, A)).toMatchObject({ followers: 1 });
  });

  it('wie iets deelde, blijft met naam bij die recensie en heeft een profielpagina', async () => {
    expect(await reviewer(null, C)).toMatchObject({ count: 1 });
    const [{ r }] = await as<{ r: { reviews: { author: string }[] } }>(null, `select cheese_reviews('comte') as r`);
    expect(r.reviews.map((x) => x.author)).toContain('Cees');
  });

  it('wie niets deelde en niet in de lijst staat, is voor anderen onvindbaar; voor zichzelf niet', async () => {
    await as(ADMIN, `insert into profiles (name, listed) values ('Stille Proever', false)`);
    expect(await as(null, `select name from profiles where name = 'Stille Proever'`)).toEqual([]);
    expect((await as<{ r: unknown }>(A, `select reviewer($1) as r`, [ADMIN]))[0].r).toBeNull();
    expect(await as(ADMIN, `select name, listed from profiles where user_id = $1`, [ADMIN])).toEqual([{ name: 'Stille Proever', listed: false }]);
  });
});
