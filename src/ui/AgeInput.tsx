import { useState } from 'react';
import type { AgeUnit, DateStr, StatedAge } from '../db/types';
import { formatStatedAge } from '../lib/age';
import { Chip, Input } from './controls';

const PRESETS: StatedAge[] = [
  { value: 6, unit: 'weken' },
  { value: 4, unit: 'maanden' },
  { value: 8, unit: 'maanden' },
  { value: 12, unit: 'maanden' },
  { value: 18, unit: 'maanden' },
  { value: 24, unit: 'maanden' },
  { value: 36, unit: 'maanden' },
];
const UNITS: AgeUnit[] = ['dagen', 'weken', 'maanden', 'jaren'];
const short = (a: StatedAge) => `${a.value} ${a.unit === 'weken' ? 'wk' : a.unit === 'maanden' ? 'mnd' : a.unit}`;
const same = (a?: StatedAge, b?: StatedAge) => !!a && !!b && a.value === b.value && a.unit === b.unit;

export interface AgeValue {
  statedAge?: StatedAge;
  productionDate?: DateStr;
}

/** Leeftijd zoals de kaasboer of het etiket hem opgeeft, of de productiedatum. */
export function AgeInput({ value, onChange }: { value: AgeValue; onChange: (v: AgeValue) => void }) {
  const isPreset = PRESETS.some((p) => same(p, value.statedAge));
  const [mode, setMode] = useState<'presets' | 'custom' | 'date'>(
    value.productionDate ? 'date' : value.statedAge && !isPreset ? 'custom' : 'presets',
  );
  const custom = value.statedAge ?? { value: 0, unit: 'maanden' as AgeUnit };

  return (
    <div className="space-y-3">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {PRESETS.map((p) => (
          <Chip
            key={short(p)}
            size="lg"
            selected={mode === 'presets' && same(p, value.statedAge)}
            onClick={() => {
              setMode('presets');
              onChange(same(p, value.statedAge) ? {} : { statedAge: p });
            }}
          >
            {short(p)}
          </Chip>
        ))}
      </div>
      <div className="flex gap-2">
        <Chip selected={mode === 'custom'} onClick={() => setMode('custom')}>
          Andere leeftijd
        </Chip>
        <Chip
          selected={mode === 'date'}
          onClick={() => {
            setMode('date');
            onChange({ productionDate: value.productionDate });
          }}
        >
          Productiedatum
        </Chip>
      </div>
      {mode === 'custom' && (
        <div className="flex gap-2">
          <Input
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            className="w-24 shrink-0 text-center"
            value={custom.value || ''}
            onChange={(e) => onChange({ statedAge: { ...custom, value: Number(e.target.value.replace(',', '.')) } })}
            placeholder="0"
            aria-label="Leeftijd"
          />
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {UNITS.map((u) => (
              <Chip key={u} selected={custom.unit === u} onClick={() => onChange({ statedAge: { ...custom, unit: u } })}>
                {u}
              </Chip>
            ))}
          </div>
        </div>
      )}
      {mode === 'date' && (
        <Input
          type="date"
          value={value.productionDate ?? ''}
          onChange={(e) => onChange({ productionDate: e.target.value || undefined })}
          aria-label="Productiedatum"
        />
      )}
      {mode !== 'date' && value.statedAge && value.statedAge.value > 0 && (
        <p className="text-sm text-muted">Opgegeven: {formatStatedAge(value.statedAge)}</p>
      )}
    </div>
  );
}
