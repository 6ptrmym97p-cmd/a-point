import { newId } from '../../db/db';
import { t as translate } from '../../i18n';
import { SupabaseError, type Supabase } from '../supabase';
import type { Contribution, ContributionData, ContributionKind, ContributionStatus } from './merge';

/**
 * Praat met de gedeelde catalogus. Twee uitvoeringen:
 * - Supabase (VITE_SUPABASE_URL en VITE_SUPABASE_ANON_KEY): rechtstreeks via de REST-API, zonder extra bibliotheek.
 *   Voorstellen doe je ingelogd met Google; nakijken doet een beheerder (Google of een inlogmail).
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

/** Foutmeldingen uit de gedeelde catalogus; dezelfde als voor de rest van Supabase. */
export { SupabaseError as CommunityError } from '../supabase';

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

export function supabaseBackend(sb: Supabase): Backend {
  const { request, token, toSession, store } = sb;

  async function list(query: string, auth: 'none' | 'optional'): Promise<Contribution[]> {
    const t = auth === 'none' ? undefined : await token();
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
      // Alleen met een echt account (Google of beheerder); anonieme accounts staan uit.
      const t = await token();
      if (!t || !sb.member()) throw new SupabaseError(translate('Log in met Google om iets voor te stellen'), 401);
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
      await request(`/rest/v1/contributions?id=eq.${id}`, { method: 'DELETE' }, await token());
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
      const s = sb.session();
      return s ? { email: s.email, anonymous: s.anonymous } : undefined;
    },
    async isAdmin() {
      const t = await token();
      if (!t || sb.session()?.anonymous) return false;
      return request<boolean>('/rest/v1/rpc/is_admin', { method: 'POST', body: '{}' }, t);
    },
    signOut: () => sb.signOut(),
    async queue() {
      const rows = await request<Row[]>('/rest/v1/rpc/contributions_for_review', { method: 'POST', body: JSON.stringify({ p_pending: true }) }, await token());
      return rows.map(fromRow);
    },
    async reviewed() {
      const rows = await request<Row[]>('/rest/v1/rpc/contributions_for_review', { method: 'POST', body: JSON.stringify({ p_pending: false }) }, await token());
      return rows.map(fromRow);
    },
    async review(id, status, reviewNote) {
      await request(
        `/rest/v1/contributions?id=eq.${id}`,
        { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status, review_note: reviewNote || null }) },
        await token(),
      );
    },
  };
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
