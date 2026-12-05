import { useLiveQuery } from 'dexie-react-hooks';
import { Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { alive, db } from '../db/db';
import { loadCatalog, type Suggestion, suggest } from '../lib/catalog';
import { styleLabel } from '../lib/labels';
import { Input } from './controls';
import { Pill } from './layout';

export function useCatalogData() {
  return useLiveQuery(async () => ({ cheeses: alive(await db.cheeses.toArray()), catalog: await loadCatalog() }), []);
}

export function NameAutocomplete({
  value,
  onChange,
  onPick,
  picked,
  placeholder = 'Welke kaas?',
}: {
  value: string;
  onChange: (v: string) => void;
  onPick: (s: Suggestion) => void;
  picked?: boolean;
  placeholder?: string;
}) {
  const data = useCatalogData();
  const [open, setOpen] = useState(false);
  const list = useMemo(() => (data && !picked ? suggest(value, data.cheeses, data.catalog) : []), [data, value, picked]);

  return (
    <div className="relative">
      <Search size={22} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
      <Input
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="words"
        enterKeyHint="done"
        className="h-14 pr-12 pl-12 text-[18px]"
      />
      {value && (
        <button
          type="button"
          aria-label="Wis naam"
          onClick={() => onChange('')}
          className="absolute top-1/2 right-2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-muted active:bg-curd-soft"
        >
          <X size={20} />
        </button>
      )}
      {open && list.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-30 mt-1 max-h-[50dvh] overflow-y-auto rounded-card border border-line bg-paper py-1 shadow-xl shadow-crust/10">
          {list.map((s) => (
            <li key={s.kind === 'cheese' ? s.cheese.id : s.entry.id}>
              <button
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  onPick(s);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-curd-soft"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[17px] text-ink">{s.kind === 'cheese' ? s.cheese.name : s.entry.name}</div>
                  <div className="truncate text-sm text-muted">{describe(s)}</div>
                </div>
                {s.kind === 'cheese' && <Pill tone="wax">op je plank</Pill>}
                {s.kind === 'catalog' && s.own && <Pill>eigen</Pill>}
                {s.kind === 'catalog' && !s.own && s.entry.pdo && <Pill tone="line">AOP</Pill>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function describe(s: Suggestion): string {
  const x = s.kind === 'cheese' ? s.cheese : s.entry;
  return [s.kind === 'cheese' ? s.cheese.maker : undefined, x.region, x.country, styleLabel(x.style)].filter(Boolean).join(' · ');
}
