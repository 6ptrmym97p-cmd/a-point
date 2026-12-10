import { t } from '../i18n';
/**
 * Verbinding met Supabase via de REST-API, zonder extra bibliotheek: sessie, tokens verversen en inloggen.
 * Gedeeld door de gedeelde catalogus (src/lib/community) en de recensies (src/lib/social).
 *
 * Inloggen met Google gaat met PKCE: de app stuurt je naar Google via Supabase en krijgt daarna een eenmalige
 * code terug in het adres (?code=…), die ze met een geheime sleutel uit deze browser inwisselt voor een sessie.
 * Een onderschepte code is zo zonder die sleutel waardeloos.
 */

export interface Session {
  access_token: string;
  refresh_token: string;
  /** Milliseconden. */
  expires_at: number;
  anonymous: boolean;
  email?: string;
  user_id?: string;
}

export class SupabaseError extends Error {
  /** HTTP-status; leeg als er geen verbinding was. */
  readonly status?: number;
  readonly code?: string;
  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const SESSION_KEY = 'a-point.gedeeld.sessie';
const PKCE_KEY = 'a-point.inloggen';

/** Foutmeldingen van Supabase in gewone taal. */
export function explain(status: number, body: Record<string, unknown>): string {
  const code = String(body.error_code ?? body.code ?? '');
  const msg = String(body.msg ?? body.message ?? body.error_description ?? body.error ?? '');
  if (code === 'anonymous_provider_disabled' || /anonymous sign-ins are disabled/i.test(msg))
    return t('Anoniem inloggen staat uit in Supabase (Authentication → Sign In / Providers → Allow anonymous sign-ins).');
  if (code === 'otp_disabled' || /signups not allowed/i.test(msg)) return t('Dit e-mailadres heeft nog geen account. Maak het eerst aan in Supabase (Authentication → Users).');
  if (code === 'otp_expired' || /token has expired or is invalid/i.test(msg)) return t('Deze code klopt niet of is verlopen. Vraag een nieuwe mail aan.');
  if (code === 'flow_state_not_found' || code === 'flow_state_expired' || /code verifier|flow state/i.test(msg)) return t('Inloggen is verlopen. Probeer het nog een keer.');
  if (code === 'provider_disabled' || /provider is not enabled|unsupported provider/i.test(msg)) return t('Inloggen met Google staat nog uit in Supabase (zie README, "Recensies").');
  if (status === 429 || code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit') return t('Even te vaak geprobeerd. Wacht een paar minuten.');
  if (code === '23514') return t('Dit past niet (onbekend veld of ongeldige waarde).');
  if (code === '23505') return t('Deze bestaat al.');
  if (code === '22P02') return t('Niet gevonden.');
  if (code === 'P0001' && msg) return t(msg);
  if (code === '42501') return msg && !/permission denied|row-level security/i.test(msg) ? t(msg) : t('Dat mag dit account niet.');
  return msg || `Er ging iets mis (${status}).`;
}

function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

/** Het gebruikers-id uit het token (voor sessies van voor we het apart bewaarden). */
function subject(jwt: string): string | undefined {
  try {
    const part = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '='))).sub;
  } catch {
    return undefined;
  }
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** PKCE (RFC 7636): een willekeurige sleutel en de SHA-256 ervan. */
export async function pkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  return { verifier, challenge: await pkceChallenge(verifier) };
}

export async function pkceChallenge(verifier: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

type TokenReply = { access_token: string; refresh_token: string; expires_in: number; user?: { id?: string; email?: string; is_anonymous?: boolean } };

export type Supabase = ReturnType<typeof createSupabase>;

export function createSupabase(url: string, key: string) {
  const base = url.replace(/\/+$/, '');
  // Oude anon-sleutels zijn JWT's en gaan ook als Bearer mee; nieuwe publishable-sleutels alleen als apikey.
  const legacyKey = key.startsWith('eyJ');
  let session = readJson<Session>(SESSION_KEY);
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());
  let pendingLogin: Promise<void> | undefined;
  let loginError: string | undefined;

  function store(s: Session | null) {
    session = s;
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
    notify();
  }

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
      throw new SupabaseError(t('Geen verbinding. Probeer het straks nog eens.'));
    }
    const text = await res.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { message: res.ok ? undefined : text.slice(0, 200) };
    }
    if (!res.ok) {
      const b = (body ?? {}) as Record<string, unknown>;
      throw new SupabaseError(explain(res.status, b), res.status, String(b.error_code ?? b.code ?? ''));
    }
    return body as T;
  }

  /** Een verzoek zonder JSON-verwerking, bv. voor foto's in Storage. Gooit bij geen verbinding, niet bij een foutstatus. */
  async function raw(path: string, init: RequestInit = {}, token?: string): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('apikey', key);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    try {
      return await fetch(base + path, { ...init, headers });
    } catch {
      throw new SupabaseError(t('Geen verbinding. Probeer het straks nog eens.'));
    }
  }

  function toSession(r: TokenReply, email?: string): Session {
    return {
      access_token: r.access_token,
      refresh_token: r.refresh_token,
      expires_at: Date.now() + r.expires_in * 1000,
      anonymous: r.user?.is_anonymous ?? !(r.user?.email || email),
      email: r.user?.email || email,
      user_id: r.user?.id ?? subject(r.access_token),
    };
  }

  /** Een geldig token: verversen als het bijna verloopt; zonder sessie (of als verversen mislukt) desgewenst anoniem inloggen. */
  async function token(createAnonymous = false): Promise<string | undefined> {
    if (pendingLogin) await pendingLogin;
    if (session && session.expires_at - 60_000 > Date.now()) return session.access_token;
    if (session) {
      try {
        const r = await request<TokenReply>('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          body: JSON.stringify({ refresh_token: session.refresh_token }),
        });
        store(toSession(r, session.email));
        return session!.access_token;
      } catch (err) {
        // Zonder verbinding de sessie bewaren; alleen een geweigerde verversing logt uit.
        if (err instanceof SupabaseError && err.status === undefined) throw err;
        store(null);
      }
    }
    if (!createAnonymous) return undefined;
    const r = await request<TokenReply>('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ data: {} }) });
    store({ ...toSession(r), anonymous: true });
    return session!.access_token;
  }

  const back = () => location.origin + location.pathname;

  return {
    request,
    raw,
    token,
    toSession,
    store,
    session: () => session,
    /** Ingelogd met een echt account (niet anoniem)? Dan het id en e-mailadres. */
    member: () => (session && !session.anonymous && session.user_id ? { userId: session.user_id, email: session.email } : undefined),
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    /** Bezig met inloggen na terugkomst van Google, of mislukt? */
    login: () => ({ busy: !!pendingLogin, error: loginError }),
    clearLoginError() {
      loginError = undefined;
      notify();
    },

    /** Naar Google (via Supabase); je komt terug op dit adres met ?code=…, zie consumeRedirect. */
    async signInWithGoogle(returnTo = '#/account') {
      const { verifier, challenge } = await pkcePair();
      localStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, returnTo }));
      const q = new URLSearchParams({ provider: 'google', redirect_to: back(), code_challenge: challenge, code_challenge_method: 's256' });
      location.assign(`${base}/auth/v1/authorize?${q}`);
    },

    /**
     * Na terugkomst: de inloggegevens uit het adres halen (direct, vóór foutmonitoring start) en de code inwisselen.
     * Ook voor de inloglink uit een mail (#access_token=…, voor beheerders). Geeft terug of er iets te doen was.
     */
    consumeRedirect(): boolean {
      const search = new URLSearchParams(location.search);
      const hash = location.hash.slice(1);
      if (hash.includes('access_token=')) {
        const p = new URLSearchParams(hash);
        const access = p.get('access_token');
        const refresh = p.get('refresh_token');
        if (access && refresh)
          store({ access_token: access, refresh_token: refresh, expires_at: Date.now() + Number(p.get('expires_in') ?? 3600) * 1000, anonymous: false, user_id: subject(access) });
        history.replaceState(null, '', `${location.pathname}#/beheer`);
        return true;
      }
      const code = search.get('code');
      const error = search.get('error_description') ?? search.get('error') ?? (hash.startsWith('error=') ? new URLSearchParams(hash).get('error_description') : null);
      if (!code && !error) return false;
      const saved = readJson<{ verifier: string; returnTo: string }>(PKCE_KEY);
      localStorage.removeItem(PKCE_KEY);
      history.replaceState(null, '', location.pathname + (saved?.returnTo ?? '#/account'));
      if (error || !code || !saved) {
        loginError = error ? `Inloggen is niet gelukt: ${error}` : t('Inloggen is verlopen. Probeer het nog een keer.');
      } else {
        pendingLogin = request<TokenReply>('/auth/v1/token?grant_type=pkce', {
          method: 'POST',
          body: JSON.stringify({ auth_code: code, code_verifier: saved.verifier }),
        })
          .then((r) => store(toSession(r)))
          .catch((err: Error) => {
            loginError = err.message;
          })
          .finally(() => {
            pendingLogin = undefined;
            notify();
          });
      }
      notify();
      return true;
    },

    /** Uitloggen; `everywhere` logt ook alle andere apparaten uit. */
    async signOut(everywhere = false) {
      const t = session && session.expires_at > Date.now() ? session.access_token : await token().catch(() => undefined);
      store(null);
      if (t) await request(`/auth/v1/logout?scope=${everywhere ? 'global' : 'local'}`, { method: 'POST' }, t).catch(() => undefined);
    },
  };
}
