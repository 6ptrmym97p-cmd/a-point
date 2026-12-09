import { syncReviews } from '../lib/social';
import { db, deleteCheese } from './db';
import type { Cheese } from './types';

const count = (n: number, one: string, more: string) => (n === 1 ? `je ${one}` : `je ${n} ${more}`);

/**
 * Kazen van je plank halen, na een vraag. Proefmomenten, aankopen en foto's gaan mee; wat je ervan deelde,
 * trekt de app daarna ook online in. Geeft true als ze weg zijn.
 */
export async function removeCheeses(cheeses: Cheese[]): Promise<boolean> {
  if (cheeses.length === 0) return false;
  const ids = cheeses.map((c) => c.id);
  const tastings = (await db.tastings.where('cheeseId').anyOf(ids).toArray()).filter((t) => !t.deletedAt);
  const shared = tastings.filter((t) => t.shared).length;
  const what = cheeses.length === 1 ? cheeses[0].name : `${cheeses.length} kazen`;
  const these = cheeses.length === 1 ? 'deze kaas' : 'deze kazen';
  const question = [
    `${what} van je plank halen?`,
    tastings.length > 0
      ? `${capitalize(count(tastings.length, 'proefmoment', 'proefmomenten'))}, aankopen en foto's van ${these} verdwijnen ook.`
      : `Aankopen en foto's van ${these} verdwijnen ook.`,
    shared > 0 && `${capitalize(count(shared, 'gedeelde recensie', 'gedeelde recensies'))} ${shared === 1 ? 'verdwijnt' : 'verdwijnen'} ook online.`,
  ]
    .filter(Boolean)
    .join('\n\n');
  if (!confirm(question)) return false;
  for (const id of ids) await deleteCheese(id);
  if (shared > 0) void syncReviews();
  return true;
}

export const removeCheese = (cheese: Cheese) => removeCheeses([cheese]);

const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1);
