import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import type { DateStr, StatedAge } from '../db/types';
import { AGE_STOPS, formatStatedAge, nearestStop } from '../lib/age';
import { Chip, IconButton, Input } from './controls';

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
].map((t) => ({ label: t.label, index: nearestStop(t.age as StatedAge) }));

/** Leeftijd met een slider (1 week tot 5 jaar), of de productiedatum als die bekend is. */
export function AgeInput({ value, onChange }: { value: AgeValue; onChange: (v: AgeValue) => void }) {
  const [mode, setMode] = useState<'slider' | 'date'>(value.productionDate ? 'date' : 'slider');
  const index = value.statedAge ? nearestStop(value.statedAge) : undefined;
  const setIndex = (i: number) => onChange({ statedAge: AGE_STOPS[Math.min(Math.max(i, 0), LAST)] });

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Chip selected={mode === 'slider'} onClick={() => (setMode('slider'), onChange({ statedAge: value.statedAge }))}>
          Opgegeven leeftijd
        </Chip>
        <Chip selected={mode === 'date'} onClick={() => (setMode('date'), onChange({ productionDate: value.productionDate }))}>
          Productiedatum
        </Chip>
      </div>

      {mode === 'slider' ? (
        <div className="rounded-card border border-line bg-paper px-4 pt-3 pb-2">
          <div className="flex items-center justify-between">
            <IconButton label="Jonger" onClick={() => setIndex((index ?? 1) - 1)} disabled={index === 0}>
              <Minus size={22} />
            </IconButton>
            <div className={`text-center font-serif text-[26px] tabular-nums ${value.statedAge ? 'text-crust' : 'text-muted/70'}`}>
              {value.statedAge ? formatStatedAge(value.statedAge) : 'Schuif naar de leeftijd'}
            </div>
            <IconButton label="Ouder" onClick={() => setIndex((index ?? -1) + 1)} disabled={index === LAST}>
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
            className={`h-10 w-full ${index === undefined ? 'opacity-40' : ''}`}
            aria-label="Leeftijd"
            aria-valuetext={value.statedAge ? formatStatedAge(value.statedAge) : 'geen leeftijd'}
          />
          <div className="relative h-5 text-[12px] text-muted">
            {TICKS.map((t) => (
              <span
                key={t.label}
                className={`absolute whitespace-nowrap ${t.index === 0 ? '' : t.index === LAST ? '-translate-x-full' : '-translate-x-1/2'}`} style={{ left: `${(t.index / LAST) * 100}%` }}>
                {t.label}
              </span>
            ))}
          </div>
          {value.statedAge && (
            <button type="button" className="mt-1 text-sm text-muted underline" onClick={() => onChange({})}>
              Geen leeftijd
            </button>
          )}
        </div>
      ) : (
        <Input
          type="date"
          value={value.productionDate ?? ''}
          onChange={(e) => onChange({ productionDate: e.target.value || undefined })}
          aria-label="Productiedatum"
        />
      )}
    </div>
  );
}
