import { newId } from '../../db/db';
import type { Contribution, ContributionData, ContributionKind, ContributionStatus } from './merge';

/**
 * Praat met de gedeelde catalogus. Twee uitvoeringen:
 * - Supabase (VITE_SUPABASE_URL en VITE_SUPABASE_ANON_KEY): rechtstreeks via de REST-API, zonder extra bibliotheek.
 *   Voorstellen doe je anoniem ingelogd (geen e-mail); nakijken doet een beheerder met een inlogmail.
 * - Lokaal (VITE_COMMUNITY=lokaal, alleen tijdens ontwikkelen): alles in deze browser, jij bent beheerder.
 */
export interface NewContribution {
  kind: ContributionKind;
  target?: string;
  data: ContributionData;
  note?: string;
}

export interface Backend {
  /** Alle goedgekeurde aanvullingen; dat mag iedereen lezen, ook zonder inlog. */
  approved(): Promise<Contribution[]>;
  submit(c: NewContribution): Promise<Contribution>;
  /** De huidige stand van je eigen voorstellen. */
  byIds(ids: string[]): Promise<Contribution[]>;
  withdraw(id: string): Promise<void>;
  /** Beheer: inloggen met een mail (link of code), dan nakijken. */
  sendLogin(email: string): Promise<void>;
  verifyLogin(email: string, code: string): Promise<void>;
  account(): { email?: string; anonymous: boolean } | undefined;
  isAdmin(): Promise<boolean>;
  signOut(): Promise<void>;
  queue(): Promise<Contribution[]>;
  reviewed(): Promise<Contribution[]>;
  review(id: string, status: ContributionStatus, reviewNote?: string): Promise<void>;
}

export class CommunityError extends Error {}

interface Row {
  id: string;
  kind: ContributionKind;
  target: string | null;
  data: ContributionData;
  note?: string | null;
  status: ContributionStatus;
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  updated_at: string;
}
// De toelichting (note) is alleen voor beheerders, via contributions_for_review.
const COLUMNS = 'id,kind,target,data,status,review_note,created_at,reviewed_at,updated_at';
const fromRow = (r: Row): Contribution => ({
  id: r.id,
  kind: r.kind,
  target: r.target,
  data: r.data,
  note: r.note ?? null,
  status: r.status,
  reviewNote: r.review_note,
  createdAt: r.created_at,
  reviewedAt: r.reviewed_at,
  updatedAt: r.updated_at,
});

interface Session {
  access_token: string;
  refresh_token: string;
  /** Milliseconden. */
  expires_at: number;
  anonymous: boolean;
  email?: string;
}
const SESSION_KEY = 'a-point.gedeeld.sessie';

/** Foutmeldingen van Supabase in gewone taal. */
function explain(status: number, body: Record<string, unknown>): string {
  const code = String(body.error_code ?? body.code ?? '');
  const msg = String(body.msg ?? body.message ?? body.error_description ?? body.error ?? '');
  if (code === 'anonymous_provider_disabled' || /anonymous sign-ins are disabled/i.test(msg))
    return 'Anoniem inloggen staat uit in Supabase (Authentication → Sign In / Providers → Allow anonymous sign-ins).';
  if (code === 'otp_disabled' || /signups not allowed/i.test(msg)) return 'Dit e-mailadres heeft nog geen account. Maak het eerst aan in Supabase (Authentication → Users).';
  if (code === 'otp_expired' || /token has expired or is invalid/i.test(msg)) return 'Deze code klopt niet of is verlopen. Vraag een nieuwe mail aan.';
  if (status === 429 || code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit') return 'Even te vaak geprobeerd. Wacht een paar minuten.';
  if (code === '23514') return 'Dit voorstel past niet in de catalogus (onbekend veld of ongeldige waarde).';
  if (code === 'P0001' && msg) return msg;
  if (code === '42501') return 'Dat mag dit account niet.';
  return msg || `Er ging iets mis (${status}).`;
}

export function supabaseBackend(url: string, key: string): Backend {
  const base = url.replace(/\/+$/, '');
  // Oude anon-sleutels zijn JWT's en gaan ook als Bearer mee; nieuwe publishable-sleutels alleen als apikey.
  const legacyKey = key.startsWith('eyJ');
  let session: Session | null = null;
  try {
    session = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
  } catch {
    session = null;
  }
  const store = (s: Session | null) => {
    session = s;
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  };

  async function request<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('apikey', key);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    else if (legacyKey) headers.set('Authorization', `Bearer ${key}`);
    if (init.body) headers.set('Content-Type', 'application/json');
    let res: Response;
    try {
      res = await fetch(base + path, { ...init, headers });
    } catch {
      throw new CommunityError('Geen verbinding met de gedeelde catalogus.');
    }
    const text = await res.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { message: res.ok ? undefined : text.slice(0, 200) };
    }
    if (!res.ok) throw new CommunityError(explain(res.status, body ?? {}));
    return body as T;
  }

  function toSession(r: { access_token: string; refresh_token: string; expires_in: number; user?: { email?: string; is_anonymous?: boolean } }, email?: string): Session {
    return {
      access_token: r.access_token,
      refresh_token: r.refresh_token,
      expires_at: Date.now() + r.expires_in * 1000,
      anonymous: r.user?.is_anonymous ?? !(r.user?.email || email),
      email: r.user?.email || email,
    };
  }

  /** Een geldig token: verversen als het bijna verloopt; zonder sessie (of als verversen mislukt) anoniem inloggen. */
  async function token(createAnonymous: boolean): Promise<string | undefined> {
    if (session && session.expires_at - 60_000 > Date.now()) return session.access_token;
    if (session) {
      try {
        const r = await request<Parameters<typeof toSession>[0]>('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          body: JSON.stringify({ refresh_token: session.refresh_token }),
        });
        store(toSession(r, session.email));
        return session!.access_token;
      } catch {
        store(null);
      }
    }
    if (!createAnonymous) return undefined;
    const r = await request<Parameters<typeof toSession>[0]>('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ data: {} }) });
    store({ ...toSession(r), anonymous: true });
    return session!.access_token;
  }

  async function list(query: string, auth: 'none' | 'optional' | 'required'): Promise<Contribution[]> {
    const t = auth === 'none' ? undefined : await token(auth === 'required');
    const rows = await request<Row[]>(`/rest/v1/contributions?select=${COLUMNS}&${query}`, {}, t);
    return rows.map(fromRow);
  }

  return {
    async approved() {
      const out: Contribution[] = [];
      // De API geeft hooguit 1000 rijen per keer.
      for (let offset = 0; ; offset += 1000) {
        const page = await list(`status=eq.approved&order=id&limit=1000&offset=${offset}`, 'none');
        out.push(...page);
        if (page.length < 1000) return out;
      }
    },
    async submit(c) {
      const t = await token(true);
      // Eigen id en return=minimal: dan hoeft de database niets terug te geven wat je niet mag lezen.
      const id = newId();
      await request(
        '/rest/v1/contributions',
        { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ id, kind: c.kind, target: c.target ?? null, data: c.data, note: c.note || null }) },
        t,
      );
      const now = new Date().toISOString();
      return { id, kind: c.kind, target: c.target ?? null, data: c.data, note: c.note ?? null, status: 'pending', createdAt: now, updatedAt: now };
    },
    async byIds(ids) {
      if (!ids.length) return [];
      return list(`id=in.(${ids.join(',')})`, 'optional');
    },
    async withdraw(id) {
      await request(`/rest/v1/contributions?id=eq.${id}`, { method: 'DELETE' }, await token(false));
    },
    async sendLogin(email) {
      // Werkt met de standaardmail van Supabase (een link) en met een mail die de code toont ({{ .Token }}).
      const back = encodeURIComponent(location.origin + location.pathname);
      await request(`/auth/v1/otp?redirect_to=${back}`, { method: 'POST', body: JSON.stringify({ email, create_user: false }) });
    },
    async verifyLogin(email, code) {
      const r = await request<Parameters<typeof toSession>[0]>('/auth/v1/verify', {
        method: 'POST',
        body: JSON.stringify({ type: 'email', email, token: code.trim() }),
      });
      store(toSession(r, email));
    },
    account() {
      return session ? { email: session.email, anonymous: session.anonymous } : undefined;
    },
    async isAdmin() {
      const t = await token(false);
      if (!t || session?.anonymous) return false;
      return request<boolean>('/rest/v1/rpc/is_admin', { method: 'POST', body: '{}' }, t);
    },
    async signOut() {
      const t = session?.access_token;
      store(null);
      if (t) await request('/auth/v1/logout', { method: 'POST' }, t).catch(() => undefined);
    },
    async queue() {
      const rows = await request<Row[]>('/rest/v1/rpc/contributions_for_review', { method: 'POST', body: JSON.stringify({ p_pending: true }) }, await token(false));
      return rows.map(fromRow);
    },
    async reviewed() {
      const rows = await request<Row[]>('/rest/v1/rpc/contributions_for_review', { method: 'POST', body: JSON.stringify({ p_pending: false }) }, await token(false));
      return rows.map(fromRow);
    },
    async review(id, status, reviewNote) {
      await request(
        `/rest/v1/contributions?id=eq.${id}`,
        { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status, review_note: reviewNote || null }) },
        await token(false),
      );
    },
  };
}

/** Na een klik op de inloglink staat de sessie in het adres (#access_token=…); die bewaren we en dan door naar Nakijken. */
export function consumeLoginRedirect(): boolean {
  const hash = location.hash.slice(1);
  if (!hash.includes('access_token=')) return false;
  const p = new URLSearchParams(hash);
  const access = p.get('access_token');
  const refresh = p.get('refresh_token');
  if (access && refresh) {
    const s: Session = { access_token: access, refresh_token: refresh, expires_at: Date.now() + Number(p.get('expires_in') ?? 3600) * 1000, anonymous: false };
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  }
  history.replaceState(null, '', `${location.pathname}#/beheer`);
  return true;
}

/** Alles in deze browser, om de schermen te proberen zonder Supabase. Jij bent hier de beheerder. */
export function localBackend(): Backend {
  const KEY = 'a-point.gedeeld.lokaal';
  const all = (): Contribution[] => JSON.parse(localStorage.getItem(KEY) ?? '[]');
  const save = (rows: Contribution[]) => localStorage.setItem(KEY, JSON.stringify(rows));
  return {
    approved: async () => all().filter((r) => r.status === 'approved'),
    async submit(c) {
      const now = new Date().toISOString();
      const row: Contribution = { id: newId(), kind: c.kind, target: c.target ?? null, data: c.data, note: c.note ?? null, status: 'pending', createdAt: now, updatedAt: now };
      save([...all(), row]);
      return row;
    },
    byIds: async (ids) => all().filter((r) => ids.includes(r.id)),
    withdraw: async (id) => save(all().filter((r) => r.id !== id)),
    sendLogin: async () => undefined,
    verifyLogin: async () => undefined,
    account: () => ({ email: 'lokaal', anonymous: false }),
    isAdmin: async () => true,
    signOut: async () => undefined,
    queue: async () => all().filter((r) => r.status === 'pending'),
    reviewed: async () => all().filter((r) => r.status !== 'pending').reverse(),
    async review(id, status, reviewNote) {
      const now = new Date().toISOString();
      save(all().map((r) => (r.id === id ? { ...r, status, reviewNote: reviewNote ?? null, reviewedAt: status === 'pending' ? null : now, updatedAt: now } : r)));
    },
  };
}
