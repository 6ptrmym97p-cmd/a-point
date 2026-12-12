import { Heart } from 'lucide-react';
import type { CatalogEntry } from '../db/types';
import { catalogImage, imageUrl } from '../lib/catalogImages';
import { makerOfEntry } from '../lib/makers';
import { Thumb } from './CheeseThumb';
import { CheeseTile } from './CheeseTile';
import { t } from '../i18n';

/** Tegel voor een catalogus-kaas; onder de naam de maker (zoals het wijnhuis bij Vivino), anders de streek. */
export function CatalogTile({
  e,
  title,
  sub,
  onBoard,
  wished,
  score,
  rating,
  onClick,
}: {
  e: CatalogEntry;
  /** Andere titel dan de kaasnaam, bv. de maker bij "Gemaakt door". */
  title?: string;
  sub?: string;
  onBoard: boolean;
  wished: boolean;
  score?: number;
  rating?: { average: number; count: number };
  onClick: () => void;
}) {
  const img = catalogImage(e.id);
  return (
    <CheeseTile
      image={<Thumb name={e.name} style={e.style} rind={e.rind} src={img && imageUrl(img)} className="h-full w-full" />}
      name={title ?? e.name}
      sub={sub ?? makerOfEntry(e)?.name ?? e.region ?? e.country}
      score={score}
      rating={rating}
      onClick={onClick}
      marker={
        onBoard ? (
          <span className="rounded-md bg-wax px-1.5 py-0.5 text-[11px] font-semibold text-white">{t('Op plank')}</span>
        ) : wished ? (
          <span className="grid h-6 w-6 place-items-center rounded-full bg-white/90">
            <Heart size={14} className="text-wax" fill="currentColor" />
          </span>
        ) : undefined
      }
    />
  );
}
