import type { TasteProfile } from '../../db/types';
import { SupabaseError, type Supabase } from '../supabase';
import { t } from '../../i18n';

/**
 * Recensies en profielen in Supabase (supabase/migrations/20261209000000_recensies.sql).
 * Lezen kan iedereen, ook zonder inlog; delen, melden en een naam kiezen alleen met een Google-account.
 */

export interface Profile {
  userId: string;
  name: string;
  createdAt: string;
  /** Staat in de lijst met proevers (standaard). Ontbreekt zolang de migratie voor volgen niet draaide. */
  listed?: boolean;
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
  /** Volgers, hoeveel die zelf volgt en of jij die volgt (ontbreekt als de migratie voor volgen nog niet draaide). */
  followers?: number;
  following?: number;
  followedByMe?: boolean;
  reviews: Review[];
}

/** Een proever in een lijst (zoeken, volgers, volgend). */
export interface Person {
  userId: string;
  name: string;
  count: number;
  followers: number;
  followedByMe: boolean;
}

/** De tab Volgend: hoeveel proevers je volgt en hun nieuwste recensies. */
export interface Feed {
  following: number;
  reviews: Review[];
}

export const FEED_PAGE = 30;
export const PEOPLE_PAGE = 50;

export interface ReportedReview extends Review {
  reports: number;
  reasons: string[];
}

/** Een reactie op een van jouw recensies, voor de meldingen. */
export interface CheerNote {
  reviewId: string;
  cheeseKey: string;
  cheese: string;
  userId: string;
  name: string;
  at: string;
}

export type SocialApi = ReturnType<typeof socialApi>;

export function socialApi(sb: Supabase) {
  const { request } = sb;

  /** Token van een echt account; anders een duidelijke fout. */
  async function memberToken(): Promise<string> {
    const tok = await sb.token();
    if (!tok || !sb.member()) throw new SupabaseError(t('Log eerst in met Google.'), 401);
    return tok;
  }

  const rpc = async <T>(name: string, args: object, t?: string) =>
    request<T>(`/rest/v1/rpc/${name}`, { method: 'POST', body: JSON.stringify(args) }, t ?? (await sb.token().catch(() => undefined)));

  type ProfileRow = { user_id: string; name: string; created_at: string; listed?: boolean };
  const toProfile = (r: ProfileRow): Profile => ({ userId: r.user_id, name: r.name, createdAt: r.created_at, listed: r.listed });
  /** De kolom listed bestaat pas na de migratie voor volgen; tot dan werkt alles zonder. */
  const missingColumn = (err: unknown) => err instanceof SupabaseError && (err.code === '42703' || err.code === 'PGRST204');
  const PROFILE = 'user_id,name,created_at,listed';
  const PROFILE_OLD = 'user_id,name,created_at';

  /** Volgen zonder profiel of jezelf volgen, in gewone taal. */
  function followError(err: unknown): never {
    if (err instanceof SupabaseError && err.code === '23503') throw new SupabaseError(t('Kies eerst een weergavenaam.'), err.status, err.code);
    if (err instanceof SupabaseError && err.code === '23514') throw new SupabaseError(t('Jezelf volgen kan niet.'), err.status, err.code);
    throw err;
  }

  /** Fout bij naam kiezen in gewone taal. */
  function nameError(err: unknown): never {
    if (err instanceof SupabaseError && err.code === '23505') throw new SupabaseError(t('Deze naam is al bezet. Kies een andere.'), err.status, err.code);
    if (err instanceof SupabaseError && err.code === '23514')
      throw new SupabaseError(t('Kies een naam van 2 tot 30 tekens, zonder e-mailadres of link.'), err.status, err.code);
    throw err;
  }

  return {
    async myProfile(): Promise<Profile | null> {
      const t = await memberToken();
      const get = (cols: string) => request<ProfileRow[]>(`/rest/v1/profiles?select=${cols}&user_id=eq.${sb.member()!.userId}`, {}, t);
      const rows = await get(PROFILE).catch((err) => (missingColumn(err) ? get(PROFILE_OLD) : Promise.reject(err)));
      return rows[0] ? toProfile(rows[0]) : null;
    },
    async createProfile(name: string, listed = true): Promise<Profile> {
      const t = await memberToken();
      const post = (body: object, cols: string) =>
        request<ProfileRow[]>(`/rest/v1/profiles?select=${cols}`, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) }, t);
      const rows = await post({ name: name.trim(), listed }, PROFILE)
        .catch((err) => (missingColumn(err) ? post({ name: name.trim() }, PROFILE_OLD) : Promise.reject(err)))
        .catch(nameError);
      return toProfile(rows[0]);
    },
    async renameProfile(name: string): Promise<Profile> {
      return this.updateProfile({ name: name.trim() }).catch(nameError);
    },
    /** In de lijst met proevers staan, of niet. */
    async setListed(listed: boolean): Promise<Profile> {
      return this.updateProfile({ listed });
    },
    async updateProfile(fields: { name?: string; listed?: boolean }): Promise<Profile> {
      const t = await memberToken();
      const patch = (cols: string) =>
        request<ProfileRow[]>(
          `/rest/v1/profiles?user_id=eq.${sb.member()!.userId}&select=${cols}`,
          { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(fields) },
          t,
        );
      const rows = await patch(PROFILE).catch((err) => (missingColumn(err) && fields.listed === undefined ? patch(PROFILE_OLD) : Promise.reject(err)));
      return toProfile(rows[0]);
    },

    cheeseReviews: (cheeseKey: string, limit = 50) => rpc<CheeseReviews>('cheese_reviews', { p_cheese: cheeseKey, p_limit: limit }),
    reviewer: (userId: string) => rpc<Reviewer | null>('reviewer', { p_user: userId }),

    // Volgen (supabase/migrations/20261209120000_volgen.sql)
    feed: (before?: string) => rpc<Feed>('follow_feed', { p_before: before ?? null, p_limit: FEED_PAGE }),
    /** Alle proevers in de lijst (per 50, met offset), of zoeken op naam. */
    findReviewers: (query?: string, offset = 0) => rpc<Person[]>('find_reviewers', { p_query: query?.trim() || null, p_offset: offset }),
    followList: (userId: string, kind: 'volgers' | 'volgend') => rpc<Person[]>('follow_list', { p_user: userId, p_kind: kind }),
    // Ontdekken (supabase/migrations/20261210000000_ontdekken.sql)
    /** De nieuwste recensies van iedereen; verder bladeren met `before` (createdAt van de laatste). */
    recentReviews: (before?: string) => rpc<Review[]>('recent_reviews', { p_before: before ?? null, p_limit: FEED_PAGE }),
    /** Per kaas: [aantal, gemiddelde, aantal laatste 30 dagen]. */
    cheeseRatings: () => rpc<Record<string, [number, number, number]>>('cheese_ratings', {}),
    /** Per recensie met reacties ("stinkerig"): [aantal, of jij reageerde]. */
    cheerCounts: (ids: string[]) => rpc<Record<string, [number, boolean]>>('cheer_counts', { p_ids: ids }),
    async cheer(reviewId: string): Promise<void> {
      await request(
        '/rest/v1/review_cheers',
        { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ review_id: reviewId }) },
        await memberToken(),
      );
    },
    /** Wie er bij jouw recensies reageerde, nieuwste eerst (supabase/migrations/20261210120000_meldingen.sql). */
    myCheers: async () => rpc<CheerNote[]>('my_cheers', { p_limit: 50 }, await memberToken()),
    async uncheer(reviewId: string): Promise<void> {
      const t = await memberToken();
      await request(`/rest/v1/review_cheers?review_id=eq.${encodeURIComponent(reviewId)}&user_id=eq.${sb.member()!.userId}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }, t);
    },

    /** Wie jij volgt: alleen de ids, voor de knoppen. */
    async myFollowing(): Promise<string[]> {
      const t = await memberToken();
      const rows = await request<{ followee: string }[]>(`/rest/v1/follows?select=followee&follower=eq.${sb.member()!.userId}`, {}, t);
      return rows.map((r) => r.followee);
    },
    async follow(userId: string): Promise<void> {
      await request(
        '/rest/v1/follows',
        { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ followee: userId }) },
        await memberToken(),
      ).catch(followError);
    },
    async unfollow(userId: string): Promise<void> {
      const t = await memberToken();
      await request(`/rest/v1/follows?follower=eq.${sb.member()!.userId}&followee=eq.${encodeURIComponent(userId)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }, t);
    },

    /** Delen of bijwerken: één upsert op het id van het proefmoment. */
    async upsertReview(row: ReviewRow): Promise<void> {
      await request(
        '/rest/v1/reviews?on_conflict=id',
        { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row) },
        await memberToken(),
      ).catch((err) => {
        if (err instanceof SupabaseError && err.code === '23503') throw new SupabaseError(t('Kies eerst een weergavenaam.'), err.status, err.code);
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
