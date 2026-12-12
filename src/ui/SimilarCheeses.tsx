import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import type { CatalogEntry } from '../db/types';
import { loadCatalog } from '../lib/catalog';
import { catalogImage, imageUrl } from '../lib/catalogImages';
import { milkLabel, styleLabel } from '../lib/labels';
import { similarCheeses } from '../lib/similar';
import { Thumb } from './CheeseThumb';
import { Section } from './layout';
import { t } from '../i18n';

type Traits = Parameters<typeof similarCheeses>[0];

/** Rij kaarten met kazen die op deze lijken; tik opent de catalogpagina. */
export function SimilarCheeses({ base, catalog }: { base: Traits; catalog?: CatalogEntry[] }) {
  const navigate = useNavigate();
  const loaded = useLiveQuery(() => (catalog ? Promise.resolve(catalog) : loadCatalog()), [catalog]);
  const list = loaded ? similarCheeses(base, loaded) : [];
  if (list.length === 0) return null;
  return (
    <Section title={t('Vergelijkbare kazen')}>
      <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-4 lg:overflow-visible lg:px-0">
        {list.map((e) => {
          const img = catalogImage(e.id);
          return (
            <button
              key={e.id}
              type="button"
              onClick={() => navigate(`/catalogus/${encodeURIComponent(e.id)}`)}
              className="flex w-40 shrink-0 snap-start flex-col text-left transition active:scale-[0.99] lg:w-auto"
            >
              <Thumb name={e.name} style={e.style} rind={e.rind} src={img && imageUrl(img)} className="aspect-[4/3] w-full rounded-xl" />
              <div className="pt-2">
                <div className="truncate text-[15px] font-semibold text-crust">{e.name}</div>
                <div className="truncate text-[13px] text-muted">{[styleLabel(e.style), milkLabel(e.milkAnimal), e.region ?? e.country].filter(Boolean).join(' · ')}</div>
              </div>
            </button>
          );
        })}
      </div>
    </Section>
  );
}
