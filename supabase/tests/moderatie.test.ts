/**
 * Een mail naar de beheerders bij elk nieuw voorstel (20261209130000_moderatie.sql). pg_net en de Vault van
 * Supabase bootsen we na: net.http_post schrijft het verzoek in een tabel in plaats van het te versturen.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { A, as, freshDatabase, pg } from './pg';

const STUBS = `
  create schema vault;
  create table vault.decrypted_secrets (name text, decrypted_secret text);
  create schema net;
  create table net.sent (url text, headers jsonb, body jsonb);
  create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
    returns bigint language sql as $$ insert into net.sent values (url, headers, body); select 1::bigint $$;
`;

const propose = (data: object, kind = 'maker', note: string | null = null) =>
  as<{ id: string }>(A, `insert into contributions (kind, data, note) values ($1, $2, $3) returning id`, [kind, JSON.stringify(data), note]);

const sent = async () => (await pg.query<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }>('select * from net.sent')).rows;

const secrets = (pairs: Record<string, string>) =>
  Promise.all(Object.entries(pairs).map(([k, v]) => pg.query('insert into vault.decrypted_secrets values ($1, $2)', [k, v])));

beforeEach(freshDatabase);

describe('mail naar de beheerders', () => {
  it('zonder pg_net of Vault komt een voorstel gewoon binnen', async () => {
    const [row] = await propose({ name: 'Kaasboerderij De Wei' });
    expect(row.id).toBeTruthy();
  });

  it('zonder sleutel of adres in de Vault gaat er geen mail', async () => {
    await pg.exec(STUBS);
    await secrets({ moderator_email: 'beheer@example.org' });
    await propose({ name: 'Kaasboerderij De Wei' });
    expect(await sent()).toEqual([]);
  });

  it('een nieuwe kaasmaker: één mail aan alle beheerders, met de gegevens, de toelichting en een link', async () => {
    await pg.exec(STUBS);
    await secrets({ resend_api_key: 're_test', moderator_email: 'beheer@example.org, tweede@example.org', app_url: 'https://kaas.example/' });
    await propose({ name: 'Kaasboerderij De Wei', place: 'Bodegraven' }, 'maker', 'Gekocht op de markt');
    const [mail, ...rest] = await sent();
    expect(rest).toEqual([]);
    expect(mail.url).toBe('https://api.resend.com/emails');
    expect(mail.headers.Authorization).toBe('Bearer re_test');
    expect(mail.body).toMatchObject({
      from: 'à point <onboarding@resend.dev>',
      to: ['beheer@example.org', 'tweede@example.org'],
      subject: 'à point: Nieuwe kaasmaker: Kaasboerderij De Wei',
    });
    const text = mail.body.text as string;
    expect(text).toContain('Bodegraven');
    expect(text).toContain('Gekocht op de markt');
    expect(text).toContain('Nakijken: https://kaas.example/#/beheer');
    // Wie het voorstel deed, staat er niet in.
    expect(text).not.toContain('a@example.org');
  });

  it('een mail die mislukt, houdt het voorstel niet tegen', async () => {
    await pg.exec(STUBS);
    await pg.exec(`create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
      returns bigint language plpgsql as $$ begin raise exception 'geen verbinding'; end $$;`);
    await secrets({ resend_api_key: 're_test', moderator_email: 'beheer@example.org' });
    const [row] = await propose({ name: 'Kaasboerderij De Wei' });
    expect((await pg.query('select count(*)::int as n from contributions where id = $1', [row.id])).rows).toEqual([{ n: 1 }]);
  });
});
