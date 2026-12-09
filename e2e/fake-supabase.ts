import type { Page, Route } from '@playwright/test';

/**
 * Een nep-Supabase in het geheugen, voor schermtests van inloggen en recensies zonder echte server.
 * Doet na wat de app gebruikt: inloggen met Google (PKCE), profielen, recensies, volgen en de RPC's uit
 * supabase/migrations/20261209000000_recensies.sql en 20261209120000_volgen.sql. De regels zelf testen
 * supabase/tests/recensies.test.ts en volgen.test.ts.
 */
export const SUPABASE = 'https://supabase.test';

type Row = Record<string, unknown> & { id: string; user_id: string; cheese_key: string; rating: number; tasted_on: string; created_at: string };

export class FakeSupabase {
  me = { id: '00000000-0000-4000-8000-00000000000a', email: 'proever@example.org' };
  profiles = new Map<string, { user_id: string; name: string; created_at: string }>();
  reviews = new Map<string, Row>();
  reports: { review_id: string; reason: string | null }[] = [];
  follows: { follower: string; followee: string; created_at: string }[] = [];
  verifier?: string;

  /** Een andere proever met een recensie van Comté, zodat er iets te lezen is. */
  seed() {
    const other = '00000000-0000-4000-8000-00000000000b';
    this.profiles.set(other, { user_id: other, name: 'Kaasliefhebber', created_at: '2026-10-01T10:00:00Z' });
    const base = { user_id: other, created_at: '2026-11-01T10:00:00Z', updated_at: '2026-11-01T10:00:00Z', tags: [], pairing: [] };
    this.reviews.set('r1', { ...base, id: 'r1', cheese_key: 'comte', cheese_name: 'Comté', rating: 4.5, tasted_on: '2026-11-28', notes: 'Diep nootachtig, met kristallen.', drink: 'Vin jaune', tags: ['nootachtig', 'karamel'], age_days: 540, age_exact: false });
    this.reviews.set('r2', { ...base, id: 'r2', cheese_key: 'beaufort', cheese_name: 'Beaufort', rating: 4, tasted_on: '2026-11-20' });
    return this;
  }

  async install(page: Page) {
    await page.route(`${SUPABASE}/**`, (route) => this.handle(route));
  }

  private json(route: Route, body: unknown, status = 200) {
    return route.fulfill({ status, contentType: 'application/json', headers: CORS, body: body === undefined ? '' : JSON.stringify(body) });
  }

  private session() {
    const payload = Buffer.from(JSON.stringify({ sub: this.me.id })).toString('base64url');
    return { access_token: `x.${payload}.y`, refresh_token: 'ververs', expires_in: 3600, user: { id: this.me.id, email: this.me.email, is_anonymous: false } };
  }

  private publicReview(r: Row, withCount: boolean) {
    const author = this.profiles.get(r.user_id)!;
    const count = [...this.reviews.values()].filter((x) => x.user_id === r.user_id).length;
    const out: Record<string, unknown> = {
      id: r.id, userId: r.user_id, cheeseKey: r.cheese_key, cheeseName: r.cheese_name, rating: r.rating, tastedOn: r.tasted_on,
      notes: r.notes ?? undefined, tags: r.tags ?? [], texture: r.texture ?? undefined, drink: r.drink ?? undefined, pairing: r.pairing ?? [],
      ageDays: r.age_days ?? undefined, ageExact: r.age_exact ?? undefined, createdAt: r.created_at, updatedAt: r.updated_at, author: author.name,
    };
    if (withCount) out.authorCount = count;
    return JSON.parse(JSON.stringify(out));
  }

  private person(userId: string) {
    const p = this.profiles.get(userId)!;
    return {
      userId,
      name: p.name,
      count: [...this.reviews.values()].filter((r) => r.user_id === userId).length,
      followers: this.follows.filter((f) => f.followee === userId).length,
      followedByMe: this.follows.some((f) => f.follower === this.me.id && f.followee === userId),
    };
  }

  private sorted(rows: Row[]) {
    return rows.sort((a, b) => b.tasted_on.localeCompare(a.tasted_on) || b.created_at.localeCompare(a.created_at));
  }

  private async handle(route: Route) {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();
    const body = req.postData() ? JSON.parse(req.postData()!) : undefined;
    const signedIn = (req.headers().authorization ?? '').includes(Buffer.from(JSON.stringify({ sub: this.me.id })).toString('base64url'));
    const eq = (name: string) => url.searchParams.get(name)?.replace(/^eq\./, '');

    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (path === '/auth/v1/authorize') {
      // Google slaan we over: meteen terug naar de app met een eenmalige code.
      return route.fulfill({ status: 302, headers: { location: `${url.searchParams.get('redirect_to')}?code=eenmalig` } });
    }
    if (path === '/auth/v1/token' && url.searchParams.get('grant_type') === 'pkce') {
      if (body.auth_code !== 'eenmalig' || !body.code_verifier) return this.json(route, { error_code: 'flow_state_not_found' }, 400);
      this.verifier = body.code_verifier;
      return this.json(route, this.session());
    }
    if (path === '/auth/v1/token') return this.json(route, this.session());
    if (path === '/auth/v1/logout') return this.json(route, undefined, 204);
    if (path === '/rest/v1/contributions') return this.json(route, []);

    if (path === '/rest/v1/profiles') {
      if (method === 'GET') return this.json(route, [...this.profiles.values()].filter((p) => p.user_id === eq('user_id')));
      if (!signedIn) return this.json(route, { code: '42501', message: 'permission denied' }, 401);
      const taken = [...this.profiles.values()].some((p) => p.user_id !== this.me.id && p.name.toLowerCase() === body.name.toLowerCase());
      if (taken) return this.json(route, { code: '23505', message: 'duplicate key value violates unique constraint "profiles_name_key"' }, 409);
      const p = { user_id: this.me.id, name: body.name, created_at: this.profiles.get(this.me.id)?.created_at ?? new Date().toISOString() };
      this.profiles.set(this.me.id, p);
      return this.json(route, [p], method === 'POST' ? 201 : 200);
    }

    if (path === '/rest/v1/reviews') {
      if (!signedIn) return this.json(route, { code: '42501', message: 'permission denied' }, 401);
      if (method === 'POST') {
        if (!this.profiles.has(this.me.id)) return this.json(route, { code: '23503', message: 'foreign key' }, 409);
        const old = this.reviews.get(body.id);
        if (old && old.user_id !== this.me.id) return this.json(route, { code: '42501', message: 'new row violates row-level security policy' }, 403);
        const now = new Date().toISOString();
        this.reviews.set(body.id, { ...body, user_id: this.me.id, created_at: old?.created_at ?? now, updated_at: now });
        return this.json(route, undefined, 201);
      }
      if (method === 'DELETE') {
        const r = this.reviews.get(eq('id') ?? '');
        if (r?.user_id === this.me.id) this.reviews.delete(r.id);
        return this.json(route, undefined, 204);
      }
    }
    if (path === '/rest/v1/review_reports') {
      this.reports.push({ review_id: body.review_id, reason: body.reason });
      return this.json(route, undefined, 201);
    }

    if (path === '/rest/v1/rpc/cheese_reviews') {
      const rows = this.sorted([...this.reviews.values()].filter((r) => r.cheese_key === body.p_cheese));
      const avg = rows.length ? Math.round((rows.reduce((s, r) => s + r.rating, 0) / rows.length) * 100) / 100 : null;
      const distribution = [1, 2, 3, 4, 5].map((s) => rows.filter((r) => Math.max(1, Math.floor(r.rating)) === s).length);
      return this.json(route, { count: rows.length, average: avg, distribution, reviews: rows.map((r) => this.publicReview(r, true)) });
    }
    if (path === '/rest/v1/rpc/reviewer') {
      const p = this.profiles.get(body.p_user);
      if (!p) return this.json(route, null);
      const rows = this.sorted([...this.reviews.values()].filter((r) => r.user_id === p.user_id));
      const { followers, followedByMe } = this.person(p.user_id);
      const following = this.follows.filter((f) => f.follower === p.user_id).length;
      return this.json(route, {
        userId: p.user_id, name: p.name, since: p.created_at, count: rows.length, followers, following, followedByMe,
        reviews: rows.map((r) => this.publicReview(r, false)),
      });
    }

    if (path === '/rest/v1/follows') {
      if (method === 'GET') return this.json(route, this.follows.filter((f) => f.follower === eq('follower')).map((f) => ({ followee: f.followee })));
      if (!signedIn) return this.json(route, { code: '42501', message: 'permission denied' }, 401);
      if (method === 'POST') {
        if (!this.profiles.has(this.me.id)) return this.json(route, { code: '23503', message: 'foreign key' }, 409);
        if (!this.follows.some((f) => f.follower === this.me.id && f.followee === body.followee))
          this.follows.push({ follower: this.me.id, followee: body.followee, created_at: new Date().toISOString() });
        return this.json(route, undefined, 201);
      }
      if (method === 'DELETE') {
        this.follows = this.follows.filter((f) => !(f.follower === this.me.id && f.followee === eq('followee')));
        return this.json(route, undefined, 204);
      }
    }
    if (path === '/rest/v1/rpc/follow_feed') {
      const mine = new Set(signedIn ? this.follows.filter((f) => f.follower === this.me.id).map((f) => f.followee) : []);
      const rows = [...this.reviews.values()]
        .filter((r) => mine.has(r.user_id) && (!body.p_before || r.created_at < body.p_before))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, body.p_limit ?? 30);
      return this.json(route, { following: mine.size, reviews: rows.map((r) => this.publicReview(r, true)) });
    }
    if (path === '/rest/v1/rpc/find_reviewers') {
      const q = (body.p_query ?? '').toLowerCase();
      const people = [...this.profiles.keys()]
        .filter((id) => id !== (signedIn ? this.me.id : ''))
        .map((id) => this.person(id))
        .filter((p) => (q ? p.name.toLowerCase().includes(q) : p.count > 0))
        .sort((a, b) => b.count - a.count);
      return this.json(route, people);
    }
    if (path === '/rest/v1/rpc/follow_list') {
      const ids = this.follows
        .filter((f) => (body.p_kind === 'volgers' ? f.followee : f.follower) === body.p_user)
        .map((f) => (body.p_kind === 'volgers' ? f.follower : f.followee));
      return this.json(route, ids.map((id) => this.person(id)));
    }
    if (path === '/rest/v1/rpc/delete_my_account') {
      this.profiles.delete(this.me.id);
      this.follows = this.follows.filter((f) => f.follower !== this.me.id && f.followee !== this.me.id);
      for (const r of [...this.reviews.values()]) if (r.user_id === this.me.id) this.reviews.delete(r.id);
      return this.json(route, 'alles');
    }
    return this.json(route, { message: `Onbekend in nep-Supabase: ${method} ${path}` }, 404);
  }
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'apikey, authorization, content-type, prefer',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
};
