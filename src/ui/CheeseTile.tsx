import { Check, Star } from 'lucide-react';
import { t } from '../i18n';
import { formatRating } from '../lib/format';
import type { ReactNode } from 'react';
import { ScoreMark } from './ScoreMark';

/** Raster waarin zoveel mogelijk kazen tegelijk passen: 3 per rij op de telefoon, tot 7 op desktop. */
export const TILE_GRID = 'grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 lg:gap-x-4 lg:gap-y-6 xl:grid-cols-7';

/** Compacte kaastegel: vooral foto, daaronder alleen de naam (en eventueel één regel, zoals het huis). */
export function CheeseTile({
  image,
  name,
  sub,
  score,
  rating,
  marker,
  selected,
  onClick,
}: {
  image: ReactNode;
  name: string;
  sub?: string;
  score?: number;
  /** Wat alle proevers samen geven: gemiddelde en aantal recensies. */
  rating?: { average: number; count: number };
  marker?: ReactNode;
  /** In de kiesmodus: aangevinkt of niet (undefined: geen kiesmodus). */
  selected?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className="group flex min-w-0 flex-col text-left"
      title={sub ? `${name} · ${sub}` : name}
    >
      <div
        className={`relative aspect-square w-full overflow-hidden rounded-xl transition group-hover:brightness-[0.96] group-active:scale-[0.98] ${selected ? 'ring-3 ring-wax ring-offset-2' : ''} ${selected === false ? 'opacity-70' : ''}`}
      >
        {image}
        {score !== undefined && <ScoreMark value={score} size="xs" className="absolute bottom-1.5 left-1.5" />}
        {marker && <span className="absolute top-1.5 right-1.5">{marker}</span>}
        {selected !== undefined && (
          <span
            aria-hidden
            className={`absolute top-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-full border-2 border-white shadow ${selected ? 'bg-wax text-white' : 'bg-black/25'}`}
          >
            {selected && <Check size={14} strokeWidth={3} />}
          </span>
        )}
      </div>
      <div className="mt-1.5 line-clamp-2 text-[13px] leading-tight font-semibold text-crust lg:text-[14px]">{name}</div>
      {sub && <div className="truncate text-[12px] leading-tight text-muted lg:text-[13px]">{sub}</div>}
      {rating && (
        <div className="mt-0.5 flex items-center gap-1 text-[12px] leading-tight text-muted lg:text-[13px]" aria-label={t('{score} sterren uit {n} recensies', { score: formatRating(rating.average), n: rating.count })}>
          <Star size={12} className="shrink-0 fill-wax text-wax" aria-hidden />
          <span className="font-semibold text-crust">{formatRating(rating.average)}</span>
          <span>({rating.count})</span>
        </div>
      )}
    </button>
  );
}
