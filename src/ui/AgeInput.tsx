import { Minus, Plus } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import type { DateStr, StatedAge } from '../db/types';
import { AGE_STOPS, formatStatedAge, nearestStop } from '../lib/age';
import { Chip, IconButton, Input } from './controls';
import { t } from '../i18n';

export interface AgeValue {
  statedAge?: StatedAge;
  productionDate?: DateStr;
}

const LAST = AGE_STOPS.length - 1;
const TICKS = [
  { label: '1 wk', age: { value: 1, unit: 'weken' } },
  { label: '3 mnd', age: { value: 3, unit: 'maanden' } },
  { label: '1 jaar', age: { value: 12, unit: 'maanden' } },
  { label: '2 jaar', age: { value: 24, unit: 'maanden' } },
  { label: '5 jaar', age: { value: 60, unit: 'maanden' } },
].map((x) => ({ label: x.label, index: nearestStop(x.age as StatedAge) }));

/** Leeftijd met een slider (1 week tot 5 jaar), of de productiedatum als die bekend is. */
export function AgeInput({ value, onChange }: { value: AgeValue; onChange: (v: AgeValue) => void }) {
  const [mode, setMode] = useState<'slider' | 'date'>(value.productionDate ? 'date' : 'slider');
  const index = value.statedAge ? nearestStop(value.statedAge) : undefined;
  const setIndex = (i: number) => onChange({ statedAge: AGE_STOPS[Math.min(Math.max(i, 0), LAST)] });

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Chip selected={mode === 'slider'} onClick={() => (setMode('slider'), onChange({ statedAge: value.statedAge }))}>
          {t('Opgegeven leeftijd')}
        </Chip>
        <Chip selected={mode === 'date'} onClick={() => (setMode('date'), onChange({ productionDate: value.productionDate }))}>
          {t('Productiedatum')}
        </Chip>
      </div>

      {mode === 'slider' ? (
        <div className="rounded-card border border-line bg-paper px-4 pt-3 pb-2">
          <div className="flex items-center justify-between">
            <IconButton label={t('Jonger')} onClick={() => setIndex((index ?? 1) - 1)} disabled={index === 0}>
              <Minus size={22} />
            </IconButton>
            <div className={`text-center tabular-nums ${value.statedAge ? 'font-serif text-[26px] text-crust' : 'text-[16px] font-medium text-muted'}`}>
              {value.statedAge ? formatStatedAge(value.statedAge) : t('Schuif naar de leeftijd')}
            </div>
            <IconButton label={t('Ouder')} onClick={() => setIndex((index ?? -1) + 1)} disabled={index === LAST}>
              <Plus size={22} />
            </IconButton>
          </div>
          <input
            type="range"
            min={0}
            max={LAST}
            step={1}
            value={index ?? 15}
            onChange={(e) => setIndex(Number(e.target.value))}
            onPointerDown={() => index === undefined && setIndex(15)}
            className="h-10 w-full"
            data-leeg={index === undefined ? '' : undefined}
            style={{ '--pct': `${((index ?? 15) / LAST) * 100}%` } as CSSProperties}
            aria-label={t('Leeftijd')}
            aria-valuetext={value.statedAge ? formatStatedAge(value.statedAge) : t('Geen leeftijd')}
          />
          <div className="relative h-5 text-[12px] text-muted">
            {TICKS.map((tick) => (
              <span
                key={tick.label}
                className={`absolute whitespace-nowrap ${tick.index === 0 ? '' : tick.index === LAST ? '-translate-x-full' : '-translate-x-1/2'}`} style={{ left: `${(tick.index / LAST) * 100}%` }}>
                {t(tick.label)}
              </span>
            ))}
          </div>
          {value.statedAge && (
            <button type="button" className="mt-1 text-sm text-muted underline" onClick={() => onChange({})}>
              {t('Geen leeftijd')}
            </button>
          )}
        </div>
      ) : (
        <Input
          type="date"
          value={value.productionDate ?? ''}
          onChange={(e) => onChange({ productionDate: e.target.value || undefined })}
          aria-label={t('Productiedatum')}
        />
      )}
    </div>
  );
}
