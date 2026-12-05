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
  marker,
  onClick,
}: {
  image: ReactNode;
  name: string;
  sub?: string;
  score?: number;
  marker?: ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className="group flex min-w-0 flex-col text-left" title={sub ? `${name} · ${sub}` : name}>
      <div className="relative aspect-square w-full overflow-hidden rounded-xl transition group-hover:brightness-[0.96] group-active:scale-[0.98]">
        {image}
        {score !== undefined && <ScoreMark value={score} size="xs" className="absolute bottom-1.5 left-1.5" />}
        {marker && <span className="absolute top-1.5 right-1.5">{marker}</span>}
      </div>
      <div className="mt-1.5 line-clamp-2 text-[13px] leading-tight font-semibold text-crust lg:text-[14px]">{name}</div>
      {sub && <div className="truncate text-[12px] leading-tight text-muted lg:text-[13px]">{sub}</div>}
    </button>
  );
}
