import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { locale, t } from '../i18n';
import { socialEnabled } from '../lib/social';
import { CHANGELOG, COMMIT, releaseItems, VERSION } from '../lib/version';
import { Card, Page, Section } from '../ui/layout';
import { ContactLine, PrivacyBody, RulesBody, SourcesBody, Updated } from './legal';

/** Over à point, met de subpagina's Bronnen en licenties, Privacy en Spelregels (#/over/bronnen, …). */
export default function About() {
  const { part } = useParams();
  if (part === 'bronnen') return <Legal title={t('Bronnen en licenties')} body={<SourcesBody />} />;
  if (part === 'privacy') return <Legal title={t('Privacy')} body={<PrivacyBody />} updated />;
  if (part === 'spelregels') return <Legal title={t('Spelregels')} body={<RulesBody />} updated />;
  return <Overview />;
}

function Legal({ title, body, updated }: { title: string; body: ReactNode; updated?: boolean }) {
  return (
    <Page back title={title}>
      {body}
      {updated && <Updated />}
    </Page>
  );
}

function Row({ to, title }: { to: string; title: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 border-b border-line px-1 py-4 font-medium text-crust last:border-b-0">
      <span className="flex-1">{title}</span>
      <ChevronRight size={20} className="shrink-0 text-muted" />
    </Link>
  );
}

function Overview() {
  return (
    <Page back title={t('Over à point')}>
      <Section>
        <div className="flex items-center gap-4">
          <img src="icon.svg" alt="" className="h-16 w-16 rounded-2xl" />
          <div>
            <div className="font-serif text-2xl text-crust">à point</div>
            <div className="text-sm text-muted">
              {t('Versie {v}', { v: VERSION })}
              {COMMIT !== 'lokaal' && <span> · {COMMIT}</span>}
            </div>
          </div>
        </div>
        <p className="mt-4 text-[15px] text-ink">
          {socialEnabled
            ? t('Ontdek kazen en kaasmakers uit de hele wereld, houd bij wat je proeft en lees wat andere proevers ervan vinden.')
            : t('Ontdek kazen en kaasmakers uit de hele wereld en houd bij wat je proeft.')}
        </p>
        <ContactLine before={t('Vragen of ideeën?')} label={t('Neem contact op')} />
      </Section>

      <Section>
        <Card className="px-3">
          <Row to="/over/bronnen" title={t('Bronnen en licenties')} />
          <Row to="/over/privacy" title={t('Privacy')} />
          {socialEnabled && <Row to="/over/spelregels" title={t('Spelregels')} />}
        </Card>
      </Section>

      <Section title={t('Wat is er nieuw')}>
        <div className="space-y-5">
          {CHANGELOG.map((r) => (
            <div key={r.version}>
              <h3 className="text-sm font-medium text-muted">
                {t('Versie {v}', { v: r.version })} · {new Date(r.date).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px] text-ink">
                {releaseItems(r).map((it) => (
                  <li key={it}>{it}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <p className="mt-10 text-center text-sm text-muted">{t('© 2026 à point. Alle rechten voorbehouden.')}</p>
    </Page>
  );
}
