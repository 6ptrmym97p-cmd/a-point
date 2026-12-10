import { useEffect, useState } from 'react';
import { BUILT_IN } from './catalog';
import { canonicalId, mergedInto } from './catalogOverlay';
import { normalize } from './format';
import { lang, t } from '../i18n';

/** Extra kenmerken uit Wikidata (CC0); zie scripts/build-catalog-details.py. */
export interface CheeseDetails {
  q?: string;
  /** De Wikipedia-lijst waar de kaas uit komt (scripts/lists): [taal, titel]. */
  src?: [string, string];
  d?: string;
  wp?: [string, string];
  t?: string[];
  m?: string[];
  o?: string[];
  c?: string[];
  n?: string[];
  s?: string[];
  k?: string[];
  mk?: string[];
  y?: number;
  ta?: string;
  ea?: string;
  inao?: string;
  w?: string;
  /** Losse feitjes [label, tekst], handmatig toegevoegd. */
  x?: [string, string][];
}

// Het bestand (±270 kB) laden we pas als iemand een kaas opent; de service worker bewaart het voor offline. In het Engels
// komt daar een laag overheen met de Engelse teksten (scripts/build-catalog-details.py).
let all: Promise<Record<string, CheeseDetails>> | undefined;
const loadAll = () =>
  (all ??= Promise.all([import('../data/catalog-details.json'), lang === 'en' ? import('../data/catalog-details-en.json') : undefined]).then(([nl, en]) => {
    const base = nl.default as unknown as Record<string, CheeseDetails>;
    if (!en) return base;
    const out = { ...base };
    for (const [id, over] of Object.entries(en.default as unknown as Record<string, Partial<CheeseDetails>>)) if (out[id]) out[id] = { ...out[id], ...over };
    return out;
  }));

let byName: Map<string, string> | undefined;
/** Catalogus-id van een kaas; zonder (of met een eigen 'u:') koppeling zoeken we op exact dezelfde naam. */
export function resolveCatalogId(catalogId?: string, name?: string): string | undefined {
  if (catalogId && !catalogId.startsWith('u:')) return canonicalId(catalogId);
  if (!name) return undefined;
  // Bij dubbele namen wint de eerste (handmatig) in de catalogus.
  byName ??= new Map([...BUILT_IN].reverse().map((e) => [normalize(e.name), e.id] as const));
  return byName.get(normalize(name));
}

export function useDetails(catalogId?: string, name?: string): CheeseDetails | undefined {
  const id = resolveCatalogId(catalogId, name);
  const [loaded, setLoaded] = useState<{ id: string; details?: CheeseDetails }>();
  useEffect(() => {
    if (!id) return;
    let live = true;
    loadAll().then((d) => live && setLoaded({ id, details: d[id] ?? mergedInto(id).map((m) => d[m]).find(Boolean) }));
    return () => {
      live = false;
    };
  }, [id]);
  return id && loaded?.id === id ? loaded.details : undefined;
}

export interface WikiSummary {
  extract: string;
  url: string;
  lang: string;
}

/** Inleiding van het Wikipedia-artikel (CC BY-SA), alleen online op te halen; daarna uit de cache. */
export function useWikipedia(wp?: [string, string]): WikiSummary | undefined | null {
  const [loaded, setLoaded] = useState<{ key: string; summary: WikiSummary | null }>();
  const key = wp?.join(':');
  useEffect(() => {
    if (!wp || !key) return;
    let live = true;
    const setSummary = (summary: WikiSummary | null) => live && setLoaded({ key, summary });
    const [lang, title] = wp;
    fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const extract = typeof j?.extract === 'string' ? j.extract.trim() : '';
        const url = typeof j?.content_urls?.desktop?.page === 'string' ? j.content_urls.desktop.page : `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`;
        setSummary(extract ? { extract, url, lang } : null);
      })
      .catch(() => setSummary(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!key) return null;
  return loaded?.key === key ? loaded.summary : undefined;
}

/** Keurmerken kort en in het Nederlands; dubbelingen (AOP/BOB in drie talen) vallen samen. */
const CERTS: [RegExp, string][] = [
  [/^(beschermde oorsprongsbenaming|appellation d'origine protégée|denominazione di origine protetta|protected designation of origin)$/i, 'BOB (AOP)'],
  [/^appellation d'origine contrôlée$/i, 'AOC'],
  [/^(beschermde geografische aanduiding|protected geographical indication)$/i, 'BGA'],
  [/^gegarandeerde traditionele specialiteit$/i, 'GTS'],
  [/^prodotto agroalimentare tradizionale$/i, 'Traditioneel Italiaans product (PAT)'],
  [/^sicily's traditional food products$/i, 'Traditioneel Siciliaans product'],
  [/^oorsprongsbenaming$/i, ''],
];
export function certLabels(c: string[] = []): string[] {
  const out: string[] = [];
  for (const raw of c) {
    const hit = CERTS.find(([re]) => re.test(raw));
    const label = hit ? hit[1] : raw;
    if (label && !out.includes(label)) out.push(label);
  }
  return out.map((l) => t(l));
}

export function yearLabel(y: number): string {
  return y < 0 ? t('{n} v.Chr.', { n: String(-y) }) : String(y);
}

/** Links naar andere databases; de URL-vormen komen uit Wikidata zelf (P1630). */
export function detailLinks(d: CheeseDetails): { label: string; href: string }[] {
  const links: { label: string; href: string }[] = [];
  if (d.ta) links.push({ label: 'TasteAtlas', href: `https://tasteatlas.com/${d.ta}` });
  if (d.ea) links.push({ label: t('EU-register'), href: `https://ec.europa.eu/agriculture/eambrosia/geographical-indications-register/details/${d.ea}` });
  if (d.inao) links.push({ label: 'INAO', href: `https://www.inao.gouv.fr/produit/${d.inao}` });
  if (d.w && /^https?:\/\//.test(d.w)) links.push({ label: t('Website'), href: d.w });
  if (d.q) links.push({ label: 'Wikidata', href: `https://www.wikidata.org/wiki/${d.q}` });
  return links;
}
