import { ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import { lang, t } from '../i18n';
import { certLabels, detailLinks, useDetails, useWikipedia, yearLabel } from '../lib/details';
import { Section } from './layout';

/**
 * "Over deze kaas": inleiding uit Wikipedia, kenmerken uit Wikidata en links naar andere databases.
 * Verschijnt alleen als er iets bekend is. De inleiding alleen als het artikel in de taal van de app is; anders de korte
 * omschrijving en een link naar het artikel.
 */
export function CheeseInfo({ catalogId, name }: { catalogId?: string; name: string }) {
  const d = useDetails(catalogId, name);
  const wp = d?.wp;
  const wiki = useWikipedia(wp?.[0] === lang ? wp : undefined);
  const [open, setOpen] = useState(false);
  if (!d) return null;

  const facts: [string, string | undefined][] = [
    [t('Soort'), d.t?.join(', ')],
    [t('Gemaakt van'), d.m?.join(', ')],
    [t('Herkomst'), d.o?.join(', ')],
    [t('Keurmerk'), certLabels(d.c).join(', ')],
    [t('Vernoemd naar'), d.n?.join(', ')],
    [t('Vorm'), d.s?.join(', ')],
    [t('Kleur'), d.k?.join(', ')],
    [t('Maker'), d.mk?.join(', ')],
    [t('Sinds'), d.y !== undefined ? yearLabel(d.y) : undefined],
    ...(d.x ?? []),
  ];
  const shown = facts.filter((f): f is [string, string] => !!f[1]);
  const long = (wiki?.extract.length ?? 0) > 420;
  const links = detailLinks(d);
  // Artikel in een andere taal dan de app: geen inleiding, wel een link.
  if (wp && wp[0] !== lang)
    links.unshift({ label: t('Wikipedia ({taal})', { taal: wp[0].toUpperCase() }), href: `https://${wp[0]}.wikipedia.org/wiki/${encodeURIComponent(wp[1].replace(/ /g, '_'))}` });
  const credit = d.src && (
    <p className="mt-4 text-[13px] text-muted">
      {t('Opgenomen uit')}{' '}
      <a href={`https://${d.src[0]}.wikipedia.org/wiki/${encodeURIComponent(d.src[1].replace(/ /g, '_'))}`} target="_blank" rel="noreferrer" className="underline">
        {d.src[1]}
      </a>{' '}
      (Wikipedia, CC BY-SA)
    </p>
  );
  // Alleen een bronvermelding en verder niets: geen leeg blok, wel de naamsvermelding.
  if (!wp && !d.d && shown.length === 0 && links.length === 0) return credit ? <div className="mt-6">{credit}</div> : null;

  return (
    <Section title={t('Over deze kaas')}>
      {wiki ? (
        <div>
          <p className={`text-[16px] leading-relaxed text-crust ${long && !open ? 'line-clamp-5' : ''}`}>{wiki.extract}</p>
          <p className="mt-1.5 text-[13px] text-muted">
            {long && (
              <button type="button" onClick={() => setOpen((v) => !v)} className="mr-3 font-semibold text-crust underline-offset-4 hover:underline">
                {open ? t('Minder') : t('Meer lezen')}
              </button>
            )}
            {t('Uit')}{' '}
            <a href={wiki.url} target="_blank" rel="noreferrer" className="underline">
              Wikipedia
            </a>
            , CC BY-SA 4.0
          </p>
        </div>
      ) : wiki === undefined && wp?.[0] === lang ? (
        <div className="space-y-2" aria-hidden="true">
          <div className="h-4 w-full animate-pulse rounded bg-paper" />
          <div className="h-4 w-5/6 animate-pulse rounded bg-paper" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-paper" />
        </div>
      ) : (
        d.d && <p className="text-[16px] text-crust">{d.d.charAt(0).toUpperCase() + d.d.slice(1).replace(/\.$/, '')}.</p>
      )}

      {shown.length > 0 && (
        <dl className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 border-t border-line text-[15px]">
          {shown.map(([label, value]) => (
            <div key={label} className="col-span-2 grid grid-cols-subgrid border-b border-line py-2.5">
              <dt className="text-muted">{label}</dt>
              <dd className="text-crust">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {links.map((l) => (
          <a
            key={l.label}
            href={l.href}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center gap-1 rounded-lg bg-paper px-3 text-[14px] font-medium text-crust hover:bg-[#ece7de]"
          >
            {l.label} <ArrowUpRight size={14} className="text-muted" />
          </a>
        ))}
      </div>
      {credit}
    </Section>
  );
}
