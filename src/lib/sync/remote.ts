import { SupabaseError, type Supabase } from '../supabase';
import type { Remote, RemoteRow } from './engine';

const BUCKET = 'fotos';

/** De kaasplank in je account bij Supabase: sync_push/sync_pull en je foto's in Storage (fotos/<jouw id>/<foto id>). */
export function supabaseRemote(sb: Supabase, userId: string): Remote & { removeAllPhotos(): Promise<void> } {
  async function token(): Promise<string> {
    const t = await sb.token();
    if (!t || sb.member()?.userId !== userId) throw new SupabaseError('Log eerst in met Google.');
    return t;
  }
  const path = (id: string) => `${userId}/${encodeURIComponent(id)}`;

  async function failed(res: Response, what: string): Promise<never> {
    const body = await res.json().catch(() => ({}) as Record<string, unknown>);
    throw new SupabaseError(`${what} lukte niet (${res.status}${body?.message ? `: ${body.message}` : ''}).`, res.status);
  }

  return {
    async push(rows: RemoteRow[]) {
      return sb.request<number>('/rest/v1/rpc/sync_push', { method: 'POST', body: JSON.stringify({ p_rows: rows }) }, await token());
    },
    async pull(since: number) {
      return sb.request<{ rows: RemoteRow[]; last: number; more: boolean }>(
        '/rest/v1/rpc/sync_pull',
        { method: 'POST', body: JSON.stringify({ p_since: since, p_limit: 500 }) },
        await token(),
      );
    },
    async upload(id: string, blob: Blob) {
      const res = await sb.raw(
        `/storage/v1/object/${BUCKET}/${path(id)}`,
        { method: 'POST', headers: { 'x-upsert': 'true', 'Content-Type': blob.type || 'image/jpeg', 'Cache-Control': 'max-age=31536000' }, body: blob },
        await token(),
      );
      if (!res.ok) await failed(res, 'Foto bewaren');
    },
    async download(id: string) {
      const res = await sb.raw(`/storage/v1/object/authenticated/${BUCKET}/${path(id)}`, {}, await token());
      // Storage meldt een ontbrekend bestand als 400 of 404.
      if (res.status === 400 || res.status === 404) return undefined;
      if (!res.ok) await failed(res, 'Foto ophalen');
      return res.blob();
    },
    /** Bij account verwijderen: al je foto's uit Storage (de database mag dat zelf niet). */
    async removeAllPhotos() {
      const t = await token();
      for (;;) {
        const res = await sb.raw(
          `/storage/v1/object/list/${BUCKET}`,
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix: userId, limit: 1000, offset: 0 }) },
          t,
        );
        // Geen bucket (de migratie voor de kaasplank draaide niet): dan zijn er ook geen foto's.
        if (res.status === 400 || res.status === 404) return;
        if (!res.ok) await failed(res, "Foto's opzoeken");
        const files = ((await res.json()) as { name: string; id: string | null }[]).filter((f) => f.id);
        if (!files.length) return;
        const del = await sb.raw(
          `/storage/v1/object/${BUCKET}`,
          { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: files.map((f) => `${userId}/${f.name}`) }) },
          t,
        );
        if (!del.ok) await failed(del, "Foto's verwijderen");
        if (files.length < 1000) return;
      }
    },
  };
}
