import { ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import { certLabels, detailLinks, useDetails, useWikipedia, yearLabel } from '../lib/details';
import { Section } from './layout';

/**
 * "Over deze kaas": inleiding uit Wikipedia, kenmerken uit Wikidata en links naar andere databases.
 * Verschijnt alleen als er iets bekend is.
 */
export function CheeseInfo({ catalogId, name }: { catalogId?: string; name: string }) {
  const d = useDetails(catalogId, name);
  const wiki = useWikipedia(d?.wp);
  const [open, setOpen] = useState(false);
  if (!d) return null;

  const facts: [string, string | undefined][] = [
    ['Soort', d.t?.join(', ')],
    ['Gemaakt van', d.m?.join(', ')],
    ['Herkomst', d.o?.join(', ')],
    ['Keurmerk', certLabels(d.c).join(', ')],
    ['Vernoemd naar', d.n?.join(', ')],
    ['Vorm', d.s?.join(', ')],
    ['Kleur', d.k?.join(', ')],
    ['Maker', d.mk?.join(', ')],
    ['Sinds', d.y !== undefined ? yearLabel(d.y) : undefined],
    ...(d.x ?? []),
  ];
  const shown = facts.filter((f): f is [string, string] => !!f[1]);
  const long = (wiki?.extract.length ?? 0) > 420;
  const links = detailLinks(d);
  const credit = d.src && (
    <p className="mt-4 text-[13px] text-muted">
      Opgenomen uit{' '}
      <a href={`https://${d.src[0]}.wikipedia.org/wiki/${encodeURIComponent(d.src[1].replace(/ /g, '_'))}`} target="_blank" rel="noreferrer" className="underline">
        {d.src[1]}
      </a>{' '}
      (Wikipedia, CC BY-SA)
    </p>
  );
  // Alleen een bronvermelding en verder niets: geen leeg blok, wel de naamsvermelding.
  if (!d.wp && !d.d && shown.length === 0 && links.length === 0) return credit ? <div className="mt-6">{credit}</div> : null;

  return (
    <Section title="Over deze kaas">
      {wiki ? (
        <div>
          <p className={`text-[16px] leading-relaxed text-crust ${long && !open ? 'line-clamp-5' : ''}`}>{wiki.extract}</p>
          <p className="mt-1.5 text-[13px] text-muted">
            {long && (
              <button type="button" onClick={() => setOpen((v) => !v)} className="mr-3 font-semibold text-crust underline-offset-4 hover:underline">
                {open ? 'Minder' : 'Meer lezen'}
              </button>
            )}
            Uit{' '}
            <a href={wiki.url} target="_blank" rel="noreferrer" className="underline">
              {wiki.lang === 'nl' ? 'Wikipedia' : 'de Engelse Wikipedia'}
            </a>
            , CC BY-SA 4.0
          </p>
        </div>
      ) : wiki === undefined && d.wp ? (
        <div className="space-y-2" aria-hidden="true">
          <div className="h-4 w-full animate-pulse rounded bg-paper" />
          <div className="h-4 w-5/6 animate-pulse rounded bg-paper" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-paper" />
        </div>
      ) : (
        d.d && <p className="text-[16px] text-crust">{d.d.charAt(0).toUpperCase() + d.d.slice(1)}.</p>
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
