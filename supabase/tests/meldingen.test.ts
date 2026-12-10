/**
 * Meldingen: de schrijver van een recensie ziet wie "Zo, dat ziet er stinkerig uit zeg!" riep; anderen niet.
 * In een echte Postgres (PGlite) met de rollen en het token zoals Supabase ze heeft (zie pg.ts).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { A, ANON, as, B, C, freshDatabase, profile, share } from './pg';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

interface Note {
  reviewId: string;
  cheeseKey: string;
  cheese: string;
  userId: string;
  name: string;
  at: string;
}

const inbox = async (user: string | null, limit?: number) => (await as<{ r: Note[] }>(user, `select my_cheers($1) as r`, [limit ?? null]))[0].r;
const stinky = (user: string, review: string) => as(user, `insert into review_cheers (review_id) values ($1)`, [review]);

beforeEach(async () => {
  await freshDatabase();
  await profile(A, 'Annemarie');
  await profile(B, 'Bert');
  await profile(C, 'Cees');
  await share(A, id(1), { cheese_key: 'comte', cheese_name: 'Comté', rating: 4 });
  await share(B, id(2), { cheese_key: 'roquefort', cheese_name: 'Roquefort', rating: 3 });
});

describe('meldingen bij je recensies', () => {
  it('de schrijver ziet wie reageerde, bij welke kaas, nieuwste eerst', async () => {
    await stinky(B, id(1));
    await stinky(C, id(1));
    await stinky(A, id(2));
    const mine = await inbox(A);
    expect(mine.map((n) => n.name).sort()).toEqual(['Bert', 'Cees']);
    expect(mine[0]).toMatchObject({ reviewId: id(1), cheeseKey: 'comte', cheese: 'Comté' });
    expect(await inbox(B)).toEqual([expect.objectContaining({ name: 'Annemarie', cheese: 'Roquefort', userId: A })]);
  });

  it('anderen zien niet wie er bij jouw recensie reageerde', async () => {
    await stinky(B, id(1));
    expect(await inbox(C)).toEqual([]);
    expect(await inbox(ANON)).toEqual([]);
    await expect(inbox(null)).rejects.toThrow(/permission denied/);
  });

  it('ingetrokken is weg, en de meldingen zeggen het in de taal van de app', async () => {
    await stinky(B, id(1));
    await as(B, `delete from review_cheers where review_id = $1`, [id(1)]);
    expect(await inbox(A)).toEqual([]);
    await expect(stinky(A, id(1))).rejects.toThrow(/eigen recensie reageer je niet/);
  });

  it('hooguit 100 tegelijk', async () => {
    await stinky(B, id(1));
    expect(await inbox(A, 1000)).toHaveLength(1);
  });
});
