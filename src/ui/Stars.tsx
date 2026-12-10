import { Star } from 'lucide-react';
import type { MouseEvent } from 'react';
import { formatRating } from '../lib/format';
import { t } from '../i18n';

function StarShape({ fill, size }: { fill: number; size: number }) {
  return (
    <span className="relative inline-block" style={{ width: size, height: size }}>
      <Star className="absolute inset-0 text-line" fill="currentColor" strokeWidth={0} size={size} />
      <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
        <Star className="text-wax" fill="currentColor" strokeWidth={0} size={size} />
      </span>
    </span>
  );
}

export function Stars({ value, size = 18, showNumber }: { value: number; size?: number; showNumber?: boolean }) {
  return (
    <span role="img" className="inline-flex items-center gap-1.5" aria-label={`${formatRating(value)} van 5 sterren`}>
      <span className="inline-flex">
        {[0, 1, 2, 3, 4].map((i) => (
          <StarShape key={i} size={size} fill={Math.min(Math.max(value - i, 0), 1)} />
        ))}
      </span>
      {showNumber && <span className="font-bold text-crust">{formatRating(value)}</span>}
    </span>
  );
}

/** Tik op de linkerhelft van een ster voor een halve ster. */
export function StarInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const size = 48;
  function pick(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(Math.max(e.clientX - rect.left, 0), rect.width - 1);
    const raw = (x / rect.width) * 5;
    onChange(Math.max(0.5, Math.ceil(raw * 2) / 2));
  }
  return (
    <div className="flex flex-col items-center gap-2">
      <div
        role="slider"
        aria-label={t('Score')}
        aria-valuemin={0.5}
        aria-valuemax={5}
        aria-valuenow={value}
        tabIndex={0}
        className="flex touch-none select-none"
        onPointerDown={(e) => {
          pick(e);
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Sommige browsers weigeren capture; slepen werkt dan alleen binnen de sterren.
          }
        }}
        onPointerMove={(e) => e.buttons && pick(e)}
        onClick={pick}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') onChange(Math.min(5, value + 0.5));
          if (e.key === 'ArrowLeft') onChange(Math.max(0.5, value - 0.5));
        }}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="px-0.5">
            <StarShape size={size} fill={Math.min(Math.max(value - i, 0), 1)} />
          </span>
        ))}
      </div>
      <span className="font-serif text-2xl text-crust tabular-nums">
        {value ? formatRating(value) : t('Tik om te scoren')}
      </span>
    </div>
  );
}
