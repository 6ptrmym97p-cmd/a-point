import { alive, create, db } from '../db/db';

/** Het id van de gekozen kaasboer; een nieuw getypte naam wordt een kaasboer (of de bestaande met die naam). */
export async function resolveShop(shopId: string | undefined, newName: string): Promise<string | undefined> {
  const name = newName.trim();
  if (!name) return shopId;
  const existing = alive(await db.shops.toArray()).find((s) => s.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing.id;
  return (await create(db.shops, { name })).id;
}
