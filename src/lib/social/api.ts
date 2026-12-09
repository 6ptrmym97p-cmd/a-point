import type { TasteProfile } from '../../db/types';
import { SupabaseError, type Supabase } from '../supabase';

/**
 * Recensies en profielen in Supabase (supabase/migrations/20261209000000_recensies.sql).
 * Lezen kan iedereen, ook zonder inlog; delen, melden en een naam kiezen alleen met een Google-account.
 */

export interface Profile {
  userId: string;
  name: string;
  createdAt: string;
}

/** Wat de app deelt: velden van het proefmoment die openbaar mogen. Met wie en waar gekocht horen er nooit bij. */
export interface ReviewRow {
  id: string;
  cheese_key: string;
  cheese_name: string;
  rating: number;
  tasted_on: string;
  notes: string | null;
  tags: string[];
  texture: string | null;
  drink: string | null;
  pairing: string[];
  profile: TasteProfile | null;
  age_days: number | null;
  age_exact: boolean | null;
}

export interface Review {
  id: string;
  userId: string;
  cheeseKey: string;
  cheeseName: string;
  rating: number;
  tastedOn: string;
  notes?: string;
  tags: string[];
  texture?: string;
  drink?: string;
  pairing: string[];
  profile?: TasteProfile;
  ageDays?: number;
  ageExact?: boolean;
  createdAt: string;
  updatedAt: string;
  /** De weergavenaam van de proever. */
  author: string;
  /** Hoeveel recensies die proever in totaal deelde (op de kaaspagina). */
  authorCount?: number;
}

export interface CheeseReviews {
  count: number;
  average: number | null;
  /** Aantal per 1 tot 5 sterren. */
  distribution: number[];
  reviews: Review[];
}

export interface Reviewer {
  userId: string;
  name: string;
  since: string;
  count: number;
  reviews: Review[];
}

export interface ReportedReview extends Review {
  reports: number;
  reasons: string[];
}

export type SocialApi = ReturnType<typeof socialApi>;

export function socialApi(sb: Supabase) {
  const { request } = sb;

  /** Token van een echt account; anders een duidelijke fout. */
  async function memberToken(): Promise<string> {
    const t = await sb.token();
    if (!t || !sb.member()) throw new SupabaseError('Log eerst in met Google.', 401);
    return t;
  }

  const rpc = async <T>(name: string, args: object, t?: string) =>
    request<T>(`/rest/v1/rpc/${name}`, { method: 'POST', body: JSON.stringify(args) }, t ?? (await sb.token().catch(() => undefined)));

  const toProfile = (r: { user_id: string; name: string; created_at: string }): Profile => ({ userId: r.user_id, name: r.name, createdAt: r.created_at });

  /** Fout bij naam kiezen in gewone taal. */
  function nameError(err: unknown): never {
    if (err instanceof SupabaseError && err.code === '23505') throw new SupabaseError('Deze naam is al bezet. Kies een andere.', err.status, err.code);
    if (err instanceof SupabaseError && err.code === '23514')
      throw new SupabaseError('Kies een naam van 2 tot 30 tekens, zonder e-mailadres of link.', err.status, err.code);
    throw err;
  }

  return {
    async myProfile(): Promise<Profile | null> {
      const t = await memberToken();
      const rows = await request<{ user_id: string; name: string; created_at: string }[]>(
        `/rest/v1/profiles?select=user_id,name,created_at&user_id=eq.${sb.member()!.userId}`,
        {},
        t,
      );
      return rows[0] ? toProfile(rows[0]) : null;
    },
    async createProfile(name: string): Promise<Profile> {
      const t = await memberToken();
      const rows = await request<{ user_id: string; name: string; created_at: string }[]>(
        '/rest/v1/profiles?select=user_id,name,created_at',
        { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ name: name.trim() }) },
        t,
      ).catch(nameError);
      return toProfile(rows[0]);
    },
    async renameProfile(name: string): Promise<Profile> {
      const t = await memberToken();
      const rows = await request<{ user_id: string; name: string; created_at: string }[]>(
        `/rest/v1/profiles?user_id=eq.${sb.member()!.userId}&select=user_id,name,created_at`,
        { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ name: name.trim() }) },
        t,
      ).catch(nameError);
      return toProfile(rows[0]);
    },

    cheeseReviews: (cheeseKey: string, limit = 50) => rpc<CheeseReviews>('cheese_reviews', { p_cheese: cheeseKey, p_limit: limit }),
    reviewer: (userId: string) => rpc<Reviewer | null>('reviewer', { p_user: userId }),

    /** Delen of bijwerken: één upsert op het id van het proefmoment. */
    async upsertReview(row: ReviewRow): Promise<void> {
      await request(
        '/rest/v1/reviews?on_conflict=id',
        { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row) },
        await memberToken(),
      ).catch((err) => {
        if (err instanceof SupabaseError && err.code === '23503') throw new SupabaseError('Kies eerst een weergavenaam.', err.status, err.code);
        throw err;
      });
    },
    async deleteReview(id: string): Promise<void> {
      await request(`/rest/v1/reviews?id=eq.${id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }, await memberToken());
    },
    async report(id: string, reason?: string): Promise<void> {
      await request(
        '/rest/v1/review_reports',
        { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ review_id: id, reason: reason?.trim() || null }) },
        await memberToken(),
      );
    },

    /** Profiel, recensies en inlog weg. 'profiel': de inlog bij Supabase kon niet mee (zie de migratie). */
    async deleteAccount(): Promise<'alles' | 'profiel'> {
      const result = await rpc<'alles' | 'profiel'>('delete_my_account', {}, await memberToken());
      sb.store(null);
      return result;
    },

    // Beheer
    reported: async () => rpc<ReportedReview[]>('reported_reviews', {}, await memberToken()),
    async hide(id: string): Promise<void> {
      await request(`/rest/v1/reviews?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ hidden: true }) }, await memberToken());
    },
    async dismissReports(id: string): Promise<void> {
      await request(`/rest/v1/review_reports?review_id=eq.${id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }, await memberToken());
    },
  };
}
