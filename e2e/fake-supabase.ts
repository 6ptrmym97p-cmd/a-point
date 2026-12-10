import type { Page, Route } from '@playwright/test';

/**
 * Een nep-Supabase in het geheugen, voor schermtests van inloggen en recensies zonder echte server.
 * Doet na wat de app gebruikt: inloggen met Google (PKCE), profielen, recensies, volgen, reageren (stinkerig) met meldingen, voorstellen, je kaasplank
 * in je account (sync_push/sync_pull) en foto's in Storage, zoals in supabase/migrations. De regels zelf testen de
 * SQL-tests in supabase/tests.
 */
export const SUPABASE = 'https://supabase.test';

type Row = Record<string, unknown> & { id: string; user_id: string; cheese_key: string; rating: number; tasted_on: string; created_at: string };

export class FakeSupabase {
  me = { id: '00000000-0000-4000-8000-00000000000a', email: 'proever@example.org' };
  profiles = new Map<string, { user_id: string; name: string; created_at: string; listed: boolean }>();
  reviews = new Map<string, Row>();
  reports: { review_id: string; reason: string | null }[] = [];
  follows: { follower: string; followee: string; created_at: string }[] = [];
  cheers: { review_id: string; user_id: string; at?: string }[] = [];
  contributions: Record<string, unknown>[] = [];
  admin = false;
  /** Doen alsof de server even onbereikbaar is voor je kaasplank. */
  failSync = false;
  /** De kaasplank in het account (sync_push/sync_pull), gedeeld door alle apparaten die dit object gebruiken. */
  userRows = new Map<string, { tbl: string; id: string; data: Record<string, unknown>; updatedAt: number; deleted: boolean; rev: number }>();
  files = new Map<string, { body: Buffer; type: string }>();
  rev = 0;
  verifier?: string;

  /** Een andere proever met een recensie van Comté, zodat er iets te lezen is. */
  seed() {
    const other = '00000000-0000-4000-8000-00000000000b';
    this.profiles.set(other, { user_id: other, name: 'Kaasliefhebber', created_at: '2026-10-01T10:00:00Z', listed: true });
    // Nieuw en nog niets gedeeld: staat toch in de lijst, zodat je vanaf dag één kunt volgen.
    const fresh = '00000000-0000-4000-8000-00000000000c';
    this.profiles.set(fresh, { user_id: fresh, name: 'Nieuwe Proever', created_at: '2026-12-01T10:00:00Z', listed: true });
    // Wil niet in de lijst: niet te vinden.
    const hidden = '00000000-0000-4000-8000-00000000000d';
    this.profiles.set(hidden, { user_id: hidden, name: 'Stille Genieter', created_at: '2026-12-01T10:00:00Z', listed: false });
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
    // Foto's naar Storage zijn geen JSON.
    const isFile = path.startsWith('/storage/v1/object/fotos/');
    const body = !isFile && req.postData() ? JSON.parse(req.postData()!) : undefined;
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
    if (path === '/rest/v1/contributions') {
      if (method === 'POST') {
        this.contributions.push(body);
        return this.json(route, undefined, 201);
      }
      return this.json(route, []);
    }
    if (this.failSync && path.startsWith('/rest/v1/rpc/sync_')) return this.json(route, { message: 'Server even onbereikbaar' }, 503);
    if (path === '/rest/v1/rpc/sync_push') {
      if (!signedIn) return this.json(route, { code: '42501', message: 'Log eerst in met Google.' }, 403);
      let n = 0;
      for (const r of body.p_rows) {
        const k = `${r.tbl}:${r.id}`;
        const old = this.userRows.get(k);
        if (old && old.updatedAt >= r.updatedAt) continue;
        this.userRows.set(k, { ...r, data: r.deleted ? {} : r.data, rev: ++this.rev });
        n++;
      }
      return this.json(route, n);
    }
    if (path === '/rest/v1/rpc/sync_pull') {
      if (!signedIn) return this.json(route, { code: '42501', message: 'Log eerst in met Google.' }, 403);
      const rows = [...this.userRows.values()].filter((r) => r.rev > (body.p_since ?? 0)).sort((a, b) => a.rev - b.rev);
      const page = rows.slice(0, body.p_limit ?? 500);
      return this.json(route, { rows: page.map(({ rev: _r, ...r }) => r), last: page.at(-1)?.rev ?? body.p_since ?? 0, more: rows.length > page.length });
    }
    if (isFile || path.startsWith('/storage/v1/')) {
      if (!signedIn) return this.json(route, { statusCode: '403', message: 'Unauthorized' }, 403);
      const prefix = `${this.me.id}/`;
      if (isFile && method === 'POST') {
        const name = decodeURIComponent(path.slice('/storage/v1/object/fotos/'.length));
        if (!name.startsWith(prefix)) return this.json(route, { statusCode: '403', message: 'new row violates row-level security policy' }, 400);
        this.files.set(name, { body: req.postDataBuffer() ?? Buffer.alloc(0), type: req.headers()['content-type'] ?? 'image/jpeg' });
        return this.json(route, { Key: `fotos/${name}` });
      }
      if (path.startsWith('/storage/v1/object/authenticated/fotos/')) {
        const f = this.files.get(decodeURIComponent(path.slice('/storage/v1/object/authenticated/fotos/'.length)));
        if (!f) return this.json(route, { statusCode: '404', error: 'not_found', message: 'Object not found' }, 400);
        return route.fulfill({ status: 200, contentType: f.type, headers: CORS, body: f.body });
      }
      if (path === '/storage/v1/object/list/fotos')
        return this.json(route, [...this.files.keys()].filter((k) => k.startsWith(prefix)).map((k) => ({ name: k.slice(prefix.length), id: k })));
      if (path === '/storage/v1/object/fotos' && method === 'DELETE') {
        for (const k of body.prefixes) this.files.delete(k);
        return this.json(route, []);
      }
    }
    if (path === '/rest/v1/rpc/is_admin') return this.json(route, signedIn && this.admin);
    if (path === '/rest/v1/rpc/contributions_for_review') return this.json(route, []);

    if (path === '/rest/v1/profiles') {
      if (method === 'GET') return this.json(route, [...this.profiles.values()].filter((p) => p.user_id === eq('user_id')));
      if (!signedIn) return this.json(route, { code: '42501', message: 'permission denied' }, 401);
      const taken =
        body.name !== undefined && [...this.profiles.values()].some((p) => p.user_id !== this.me.id && p.name.toLowerCase() === body.name.toLowerCase());
      if (taken) return this.json(route, { code: '23505', message: 'duplicate key value violates unique constraint "profiles_name_key"' }, 409);
      const old = this.profiles.get(this.me.id);
      const p = {
        user_id: this.me.id,
        name: body.name ?? old?.name,
        created_at: old?.created_at ?? new Date().toISOString(),
        listed: body.listed ?? old?.listed ?? true,
      };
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
      const offset = body.p_offset ?? 0;
      const people = [...this.profiles.values()]
        .filter((p) => p.listed && p.user_id !== (signedIn ? this.me.id : ''))
        .map((p) => this.person(p.user_id))
        .filter((p) => !q || p.name.toLowerCase().includes(q))
        .sort((a, b) => b.count - a.count || b.followers - a.followers || a.name.localeCompare(b.name))
        .slice(offset, offset + 50);
      return this.json(route, people);
    }
    if (path === '/rest/v1/rpc/follow_list') {
      const ids = this.follows
        .filter((f) => (body.p_kind === 'volgers' ? f.followee : f.follower) === body.p_user)
        .map((f) => (body.p_kind === 'volgers' ? f.follower : f.followee));
      return this.json(route, ids.map((id) => this.person(id)));
    }
    if (path === '/rest/v1/rpc/recent_reviews') {
      const rows = [...this.reviews.values()]
        .filter((r) => !body.p_before || r.created_at < body.p_before)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, body.p_limit ?? 30);
      return this.json(route, rows.map((r) => this.publicReview(r, true)));
    }
    if (path === '/rest/v1/rpc/cheese_ratings') {
      const by = new Map<string, Row[]>();
      for (const r of this.reviews.values()) by.set(r.cheese_key, [...(by.get(r.cheese_key) ?? []), r]);
      const month = new Date(Date.now() - 30 * 864e5).toISOString();
      return this.json(
        route,
        Object.fromEntries(
          [...by].map(([k, rows]) => [k, [rows.length, Math.round((rows.reduce((s, r) => s + r.rating, 0) / rows.length) * 100) / 100, rows.filter((r) => r.created_at > month).length]]),
        ),
      );
    }
    if (path === '/rest/v1/rpc/cheer_counts') {
      const out: Record<string, [number, boolean]> = {};
      for (const id of body.p_ids as string[]) {
        const n = this.cheers.filter((c) => c.review_id === id).length;
        if (n) out[id] = [n, signedIn && this.cheers.some((c) => c.review_id === id && c.user_id === this.me.id)];
      }
      return this.json(route, out);
    }
    if (path === '/rest/v1/rpc/my_cheers') {
      if (!signedIn) return this.json(route, { code: '42501', message: 'permission denied' }, 401);
      const notes = this.cheers
        .filter((c) => this.reviews.get(c.review_id)?.user_id === this.me.id)
        .map((c) => {
          const r = this.reviews.get(c.review_id)!;
          return { reviewId: c.review_id, cheeseKey: r.cheese_key, cheese: r.cheese_name, userId: c.user_id, name: this.profiles.get(c.user_id)!.name, at: c.at ?? new Date().toISOString() };
        })
        .sort((a, b) => b.at.localeCompare(a.at));
      return this.json(route, notes);
    }
    if (path === '/rest/v1/review_cheers') {
      if (!signedIn) return this.json(route, { code: '42501', message: 'permission denied' }, 401);
      if (method === 'POST') {
        if (this.reviews.get(body.review_id)?.user_id === this.me.id) return this.json(route, { code: 'P0001', message: 'Op je eigen recensie reageer je niet' }, 400);
        if (!this.cheers.some((c) => c.review_id === body.review_id && c.user_id === this.me.id)) this.cheers.push({ review_id: body.review_id, user_id: this.me.id });
        return this.json(route, undefined, 201);
      }
      if (method === 'DELETE') {
        this.cheers = this.cheers.filter((c) => !(c.review_id === eq('review_id') && c.user_id === this.me.id));
        return this.json(route, undefined, 204);
      }
    }
    if (path === '/rest/v1/rpc/delete_my_account') {
      this.profiles.delete(this.me.id);
      this.userRows.clear();
      this.follows = this.follows.filter((f) => f.follower !== this.me.id && f.followee !== this.me.id);
      for (const r of [...this.reviews.values()]) if (r.user_id === this.me.id) this.reviews.delete(r.id);
      // Zoals "on delete cascade": jouw reacties, en reacties van anderen op jouw recensies.
      this.cheers = this.cheers.filter((c) => c.user_id !== this.me.id && this.reviews.has(c.review_id));
      return this.json(route, 'alles');
    }
    return this.json(route, { message: `Onbekend in nep-Supabase: ${method} ${path}` }, 404);
  }
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'apikey, authorization, content-type, prefer, x-upsert, cache-control',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
};
