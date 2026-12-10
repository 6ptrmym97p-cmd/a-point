import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSupabase } from '../supabase';
import { supabaseBackend } from './backend';

/** Wat de app naar Supabase stuurt: adressen, sleutels en tokens. */
type Call = { url: string; method: string; headers: Headers; body?: unknown };
let calls: Call[];
let replies: { status?: number; body: unknown }[];

beforeEach(() => {
  calls = [];
  replies = [];
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  vi.stubGlobal('location', { origin: 'https://kaas.example', pathname: '/a-point/', hash: '' });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: new Headers(init.headers), body: init.body ? JSON.parse(String(init.body)) : undefined });
    const r = replies.shift() ?? { body: [] };
    return new Response(r.body === undefined ? '' : JSON.stringify(r.body), { status: r.status ?? 200 });
  });
});

const session = (token: string, anonymous = false) => ({
  access_token: token,
  refresh_token: 'r-' + token,
  expires_in: 3600,
  user: { id: 'u-' + token, email: anonymous ? undefined : 'a@example.org', is_anonymous: anonymous },
});

/** Ingelogd met Google, zoals na terugkomst van de inlogpagina. */
const signedIn = (token = 'tok1', expires_at = Date.now() + 3_600_000) =>
  localStorage.setItem(
    'a-point.gedeeld.sessie',
    JSON.stringify({ access_token: token, refresh_token: 'r-' + token, expires_at, anonymous: false, email: 'a@example.org', user_id: 'u-' + token }),
  );

describe('supabaseBackend', () => {
  it('leest goedgekeurde voorstellen zonder in te loggen, met alleen de openbare sleutel', async () => {
    const b = supabaseBackend(createSupabase('https://x.supabase.co/', 'sb_publishable_abc'));
    replies.push({ body: [{ id: '1', kind: 'maker', target: null, data: { name: 'Huis' }, status: 'approved', review_note: null, created_at: 't', reviewed_at: 't', updated_at: 't' }] });
    const rows = await b.approved();
    expect(rows[0]).toMatchObject({ id: '1', kind: 'maker', data: { name: 'Huis' } });
    expect(calls[0].url).toMatch(/^https:\/\/x\.supabase\.co\/rest\/v1\/contributions\?select=id,kind,target,data,status,/);
    expect(calls[0].url).toContain('status=eq.approved');
    expect(calls[0].headers.get('apikey')).toBe('sb_publishable_abc');
    expect(calls[0].headers.get('authorization')).toBeNull();
  });

  it('een oude anon-sleutel (JWT) gaat ook als Bearer mee', async () => {
    await supabaseBackend(createSupabase('https://x.supabase.co', 'eyJhbGciOi.test')).approved();
    expect(calls[0].headers.get('authorization')).toBe('Bearer eyJhbGciOi.test');
  });

  it('voorstellen: ingelogd insturen met eigen id en het token', async () => {
    signedIn('tok1');
    const b = supabaseBackend(createSupabase('https://x.supabase.co', 'sb_publishable_abc'));
    replies.push({ status: 201, body: undefined });
    const row = await b.submit({ kind: 'cheese', data: { name: 'Kaas' }, note: 'bron' });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ url: 'https://x.supabase.co/rest/v1/contributions', method: 'POST' });
    expect(calls[0].headers.get('authorization')).toBe('Bearer tok1');
    expect(calls[0].headers.get('prefer')).toBe('return=minimal');
    expect(calls[0].body).toEqual({ id: row.id, kind: 'cheese', target: null, data: { name: 'Kaas' }, note: 'bron' });
    expect(row.status).toBe('pending');
  });

  it('zonder inlog, of met een oud anoniem account, maakt de app geen anoniem account aan', async () => {
    const b = supabaseBackend(createSupabase('https://x.supabase.co', 'sb_publishable_abc'));
    await expect(b.submit({ kind: 'cheese', data: { name: 'Kaas' } })).rejects.toThrow('Log in met Google om iets voor te stellen');
    localStorage.setItem('a-point.gedeeld.sessie', JSON.stringify({ access_token: 'anon', refresh_token: 'r', expires_at: Date.now() + 3_600_000, anonymous: true, user_id: 'x' }));
    const b2 = supabaseBackend(createSupabase('https://x.supabase.co', 'sb_publishable_abc'));
    await expect(b2.submit({ kind: 'cheese', data: { name: 'Kaas' } })).rejects.toThrow('Log in met Google om iets voor te stellen');
    expect(calls).toHaveLength(0);
  });

  it('een verlopen token wordt eerst ververst', async () => {
    signedIn('oud', Date.now() - 1000);
    const b = supabaseBackend(createSupabase('https://x.supabase.co', 'sb_publishable_abc'));
    replies.push({ body: session('nieuw') }, { status: 201, body: undefined });
    await b.submit({ kind: 'cheese', data: { name: 'Kaas' } });
    expect(calls[0]).toMatchObject({ url: 'https://x.supabase.co/auth/v1/token?grant_type=refresh_token', body: { refresh_token: 'r-oud' } });
    expect(calls[1].headers.get('authorization')).toBe('Bearer nieuw');
  });

  it('foutmeldingen in gewone taal', async () => {
    signedIn('t');
    const b = supabaseBackend(createSupabase('https://x.supabase.co', 'sb_publishable_abc'));
    replies.push({ status: 400, body: { code: 'P0001', message: 'Te veel voorstellen vandaag; probeer het morgen weer' } });
    await expect(b.submit({ kind: 'cheese', data: { name: 'Kaas' } })).rejects.toThrow('Te veel voorstellen vandaag');
  });

  it('beheer: inloggen met code, dan nakijken met dat account', async () => {
    const b = supabaseBackend(createSupabase('https://x.supabase.co', 'sb_publishable_abc'));
    replies.push({ body: {} });
    await b.sendLogin('beheer@example.org');
    expect(calls[0].url).toBe('https://x.supabase.co/auth/v1/otp?redirect_to=https%3A%2F%2Fkaas.example%2Fa-point%2F');
    expect(calls[0].body).toEqual({ email: 'beheer@example.org', create_user: false });
    replies.push({ body: { ...session('admin', false), user: { email: 'beheer@example.org', is_anonymous: false } } });
    await b.verifyLogin('beheer@example.org', ' 123456 ');
    expect(calls[1].body).toEqual({ type: 'email', email: 'beheer@example.org', token: '123456' });
    expect(b.account()).toEqual({ email: 'beheer@example.org', anonymous: false });
    replies.push({ body: true }, { body: [] }, { body: undefined });
    expect(await b.isAdmin()).toBe(true);
    await b.queue();
    expect(calls[3]).toMatchObject({ url: 'https://x.supabase.co/rest/v1/rpc/contributions_for_review', body: { p_pending: true } });
    await b.review('abc', 'rejected', 'Dubbel');
    expect(calls[4]).toMatchObject({ url: 'https://x.supabase.co/rest/v1/contributions?id=eq.abc', method: 'PATCH', body: { status: 'rejected', review_note: 'Dubbel' } });
    expect(calls[4].headers.get('authorization')).toBe('Bearer admin');
  });
});
