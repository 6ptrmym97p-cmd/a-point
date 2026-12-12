import { t, tn } from '../i18n';
import { syncReviews } from '../lib/social';
import { ask } from '../ui/ask';
import { db, deleteCheese } from './db';
import type { Cheese } from './types';

/**
 * Kazen van je plank halen, na een vraag. Proefmomenten, aankopen en foto’s gaan mee; wat je ervan deelde,
 * trekt de app daarna ook online in. Geeft true als ze weg zijn.
 */
export async function removeCheeses(cheeses: Cheese[]): Promise<boolean> {
  if (cheeses.length === 0) return false;
  const ids = cheeses.map((c) => c.id);
  const tastings = (await db.tastings.where('cheeseId').anyOf(ids).toArray()).filter((t) => !t.deletedAt);
  const shared = tastings.filter((t) => t.shared).length;
  const title = cheeses.length === 1 ? t('{naam} van je plank halen?', { naam: cheeses[0].name }) : t('{n} kazen van je plank halen?', { n: cheeses.length });
  const text = [
    tastings.length > 0
      ? tn(tastings.length, 'Je proefmoment, aankopen en foto’s gaan ook weg.', 'Je {n} proefmomenten, aankopen en foto’s gaan ook weg.')
      : t('Aankopen en foto’s gaan ook weg.'),
    shared > 0 && tn(shared, 'Je gedeelde recensie verdwijnt ook online.', 'Je {n} gedeelde recensies verdwijnen ook online.'),
  ]
    .filter(Boolean)
    .join(' ');
  if (!(await ask({ title, text, ok: t('Van je plank halen'), danger: true }))) return false;
  for (const id of ids) await deleteCheese(id);
  if (shared > 0) void syncReviews();
  return true;
}

export const removeCheese = (cheese: Cheese) => removeCheeses([cheese]);

