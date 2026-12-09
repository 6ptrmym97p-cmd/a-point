import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabase, pkceChallenge } from './supabase';
import { socialApi } from './social/api';

type Call = { url: string; method: string; headers: Headers; body?: unknown };
let calls: Call[];
let replies: { status?: number; body: unknown }[];
let loc: { origin: string; pathname: string; search: string; hash: string; assign: (u: string) => void };
let assigned: string | undefined;

beforeEach(() => {
  calls = [];
  replies = [];
  assigned = undefined;
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  loc = { origin: 'https://kaas.example', pathname: '/a-point/', search: '', hash: '', assign: (u) => (assigned = u) };
  vi.stubGlobal('location', loc);
  vi.stubGlobal('history', {
    replaceState: (_: unknown, __: string, url: string) => {
      const u = new URL(url, loc.origin);
      loc.search = u.search;
      loc.hash = u.hash;
    },
  });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: new Headers(init.headers), body: init.body ? JSON.parse(String(init.body)) : undefined });
    const r = replies.shift() ?? { body: [] };
    return new Response(r.body === undefined ? '' : JSON.stringify(r.body), { status: r.status ?? 200 });
  });
});

const googleSession = { access_token: 'g-tok', refresh_token: 'g-ref', expires_in: 3600, user: { id: 'user-1', email: 'iemand@example.org', is_anonymous: false } };
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('inloggen met Google (PKCE)', () => {
  it('de challenge is de SHA-256 van de sleutel, zoals in RFC 7636', async () => {
    expect(await pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('stuurt naar Supabase met terugadres en challenge; de sleutel blijft in deze browser', async () => {
    const sb = createSupabase('https://x.supabase.co', 'sb_publishable_abc');
    await sb.signInWithGoogle('#/account');
    const u = new URL(assigned!);
    expect(u.origin + u.pathname).toBe('https://x.supabase.co/auth/v1/authorize');
    expect(u.searchParams.get('provider')).toBe('google');
    expect(u.searchParams.get('redirect_to')).toBe('https://kaas.example/a-point/');
    expect(u.searchParams.get('code_challenge_method')).toBe('s256');
    const saved = JSON.parse(localStorage.getItem('a-point.inloggen')!);
    expect(await pkceChallenge(saved.verifier)).toBe(u.searchParams.get('code_challenge'));
    expect(assigned).not.toContain(saved.verifier);
  });

  it('terug met ?code=: adres meteen schoon, code inwisselen met de sleutel, dan ingelogd', async () => {
    const sb = createSupabase('https://x.supabase.co', 'sb_publishable_abc');
    await sb.signInWithGoogle('#/account');
    const { verifier } = JSON.parse(localStorage.getItem('a-point.inloggen')!);
    loc.search = '?code=eenmalig';
    replies.push({ body: googleSession });
    expect(sb.consumeRedirect()).toBe(true);
    expect(loc.search).toBe('');
    expect(loc.hash).toBe('#/account');
    expect(sb.login().busy).toBe(true);
    await settle();
    expect(calls[0]).toMatchObject({ url: 'https://x.supabase.co/auth/v1/token?grant_type=pkce', method: 'POST', body: { auth_code: 'eenmalig', code_verifier: verifier } });
    expect(sb.member()).toEqual({ userId: 'user-1', email: 'iemand@example.org' });
    expect(sb.login()).toEqual({ busy: false, error: undefined });
    expect(localStorage.getItem('a-point.inloggen')).toBeNull();
  });

  it('een fout van Google of een verlopen sleutel wordt een melding, geen sessie', async () => {
    const sb = createSupabase('https://x.supabase.co', 'sb_publishable_abc');
    loc.search = '?error=access_denied&error_description=Geweigerd';
    expect(sb.consumeRedirect()).toBe(true);
    expect(sb.login().error).toMatch(/Geweigerd/);
    expect(sb.member()).toBeUndefined();
    loc.search = '?code=zonder-sleutel';
    sb.consumeRedirect();
    expect(sb.login().error).toMatch(/verlopen/);
    expect(calls).toHaveLength(0);
  });

  it('zonder inloggegevens in het adres gebeurt er niets', () => {
    loc.hash = '#/kaas/1';
    expect(createSupabase('https://x.supabase.co', 'k').consumeRedirect()).toBe(false);
    expect(loc.hash).toBe('#/kaas/1');
  });

  it('uitloggen op alle apparaten', async () => {
    localStorage.setItem('a-point.gedeeld.sessie', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 3600_000, anonymous: false, user_id: 'u' }));
    const sb = createSupabase('https://x.supabase.co', 'k');
    replies.push({ status: 204, body: undefined });
    await sb.signOut(true);
    expect(calls[0]).toMatchObject({ url: 'https://x.supabase.co/auth/v1/logout?scope=global', method: 'POST' });
    expect(calls[0].headers.get('authorization')).toBe('Bearer t');
    expect(sb.session()).toBeNull();
  });

  it('zonder verbinding blijft een verlopen sessie bewaard', async () => {
    localStorage.setItem('a-point.gedeeld.sessie', JSON.stringify({ access_token: 'oud', refresh_token: 'r', expires_at: Date.now() - 1000, anonymous: false, user_id: 'u' }));
    const sb = createSupabase('https://x.supabase.co', 'k');
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('offline');
    });
    await expect(sb.token()).rejects.toThrow(/Geen verbinding/);
    expect(sb.session()?.refresh_token).toBe('r');
  });
});

describe('recensies via de API', () => {
  function loggedIn() {
    localStorage.setItem('a-point.gedeeld.sessie', JSON.stringify({ access_token: 'g-tok', refresh_token: 'r', expires_at: Date.now() + 3600_000, anonymous: false, user_id: 'user-1' }));
    return socialApi(createSupabase('https://x.supabase.co', 'sb_publishable_abc'));
  }

  it('recensies van een kaas lezen kan zonder inlog', async () => {
    const api = socialApi(createSupabase('https://x.supabase.co', 'sb_publishable_abc'));
    replies.push({ body: { count: 0, average: null, distribution: [0, 0, 0, 0, 0], reviews: [] } });
    await api.cheeseReviews('comte');
    expect(calls[0]).toMatchObject({ url: 'https://x.supabase.co/rest/v1/rpc/cheese_reviews', method: 'POST', body: { p_cheese: 'comte', p_limit: 50 } });
    expect(calls[0].headers.get('authorization')).toBeNull();
  });

  it('delen is een upsert op het id van het proefmoment', async () => {
    const api = loggedIn();
    replies.push({ status: 201, body: undefined });
    const row = { id: 't1', cheese_key: 'comte', cheese_name: 'Comté', rating: 4, tasted_on: '2026-12-01', notes: null, tags: [], texture: null, drink: 'Vin jaune', pairing: [], profile: null, age_days: null, age_exact: null };
    await api.upsertReview(row);
    expect(calls[0]).toMatchObject({ url: 'https://x.supabase.co/rest/v1/reviews?on_conflict=id', method: 'POST', body: row });
    expect(calls[0].headers.get('prefer')).toBe('resolution=merge-duplicates,return=minimal');
    expect(calls[0].headers.get('authorization')).toBe('Bearer g-tok');
  });

  it('zonder Google-account geen delen, en een bezette naam in gewone taal', async () => {
    const anon = socialApi(createSupabase('https://x.supabase.co', 'k'));
    await expect(anon.deleteReview('t1')).rejects.toThrow(/Log eerst in met Google/);
    const api = loggedIn();
    replies.push({ status: 409, body: { code: '23505', message: 'duplicate key value violates unique constraint "profiles_name_key"' } });
    await expect(api.createProfile('Bas')).rejects.toThrow('Deze naam is al bezet. Kies een andere.');
  });

  it('account verwijderen logt ook uit', async () => {
    const api = loggedIn();
    replies.push({ body: 'alles' });
    expect(await api.deleteAccount()).toBe('alles');
    expect(calls[0].url).toBe('https://x.supabase.co/rest/v1/rpc/delete_my_account');
    expect(localStorage.getItem('a-point.gedeeld.sessie')).toBeNull();
  });

  it('volgen: alleen het id van wie je volgt, nogmaals volgen geeft geen fout; ontvolgen op beide ids', async () => {
    const api = loggedIn();
    replies.push({ status: 201, body: undefined }, { status: 200, body: undefined });
    await api.follow('user-2');
    expect(calls[0]).toMatchObject({ url: 'https://x.supabase.co/rest/v1/follows', method: 'POST', body: { followee: 'user-2' } });
    expect(calls[0].headers.get('prefer')).toBe('resolution=ignore-duplicates,return=minimal');
    await api.unfollow('user-2');
    expect(calls[1]).toMatchObject({ url: 'https://x.supabase.co/rest/v1/follows?follower=eq.user-1&followee=eq.user-2', method: 'DELETE' });
  });

  it('in de lijst met proevers: meesturen bij een nieuw profiel, en werkt ook als de kolom er nog niet is', async () => {
    const api = loggedIn();
    replies.push({ status: 201, body: [{ user_id: 'user-1', name: 'Bas', created_at: 'x', listed: false }] });
    expect(await api.createProfile('Bas', false)).toMatchObject({ name: 'Bas', listed: false });
    expect(calls[0]).toMatchObject({ url: 'https://x.supabase.co/rest/v1/profiles?select=user_id,name,created_at,listed', body: { name: 'Bas', listed: false } });
    // Migratie voor volgen nog niet gedraaid: zonder listed opnieuw.
    replies.push({ status: 400, body: { code: 'PGRST204', message: "Could not find the 'listed' column of 'profiles'" } }, { body: [{ user_id: 'user-1', name: 'Bas', created_at: 'x' }] });
    expect(await api.myProfile()).toMatchObject({ name: 'Bas', listed: undefined });
    expect(calls[2].url).toBe('https://x.supabase.co/rest/v1/profiles?select=user_id,name,created_at&user_id=eq.user-1');
    replies.push({ body: [{ user_id: 'user-1', name: 'Bas', created_at: 'x', listed: true }] });
    await api.setListed(true);
    expect(calls[3]).toMatchObject({ method: 'PATCH', url: 'https://x.supabase.co/rest/v1/profiles?user_id=eq.user-1&select=user_id,name,created_at,listed', body: { listed: true } });
  });

  it('alle proevers per 50, of zoeken op naam', async () => {
    const api = loggedIn();
    await api.findReviewers();
    await api.findReviewers(' kaas ', 50);
    expect(calls[0]).toMatchObject({ url: 'https://x.supabase.co/rest/v1/rpc/find_reviewers', body: { p_query: null, p_offset: 0 } });
    expect(calls[1].body).toEqual({ p_query: 'kaas', p_offset: 50 });
  });

  it('volgen zonder weergavenaam, en de tab Volgend bladert met de tijd van de laatste', async () => {
    const api = loggedIn();
    replies.push({ status: 409, body: { code: '23503', message: 'insert or update on table "follows" violates foreign key constraint' } });
    await expect(api.follow('user-2')).rejects.toThrow('Kies eerst een weergavenaam.');
    replies.push({ body: { following: 1, reviews: [] } });
    await api.feed('2026-12-01T10:00:00Z');
    expect(calls[1]).toMatchObject({ url: 'https://x.supabase.co/rest/v1/rpc/follow_feed', body: { p_before: '2026-12-01T10:00:00Z', p_limit: 30 } });
  });
});
