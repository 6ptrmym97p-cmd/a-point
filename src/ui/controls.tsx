import type {
  ButtonHTMLAttributes,
  CSSProperties,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { forwardRef } from 'react';
import { t } from '../i18n';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'lg' | 'md' | 'sm';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-wax text-white hover:bg-wax-dark active:bg-wax-dark disabled:bg-line disabled:text-muted disabled:opacity-100',
  secondary: 'bg-white text-crust border border-line hover:border-crust/30 active:bg-paper',
  ghost: 'text-crust hover:bg-paper active:bg-paper',
  danger: 'bg-white text-wax border border-wax/30 active:bg-wax/10',
};
const SIZES: Record<Size, string> = {
  lg: 'h-14 px-6 text-[17px]',
  md: 'h-11 px-4 text-[15px]',
  sm: 'h-9 px-3 text-sm',
};

export function Button({
  variant = 'primary',
  size = 'lg',
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return (
    <button
      type={type}
      className={`inline-flex select-none items-center justify-center gap-2 rounded-xl font-semibold transition active:scale-[0.98] disabled:opacity-40 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    />
  );
}

export function IconButton({
  label,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`grid h-11 w-11 place-items-center rounded-full text-crust hover:bg-paper active:bg-paper ${className}`}
      {...props}
    />
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
    </label>
  );
}

const inputClass =
  'w-full rounded-xl border border-transparent bg-paper px-4 text-base text-ink placeholder:text-muted/70 focus:border-crust/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-crust/10';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className = '', ...props }, ref) {
    return <input ref={ref} className={`h-12 ${inputClass} ${className}`} {...props} />;
  },
);

export function Textarea({ className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} className={`py-3 ${inputClass} ${className}`} {...props} />;
}

export function Select({ className = '', children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`h-12 appearance-none ${inputClass} ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Chip({
  selected,
  onClick,
  children,
  size = 'md',
}: {
  selected?: boolean;
  onClick?: () => void;
  children: ReactNode;
  size?: 'md' | 'lg';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`shrink-0 select-none rounded-full border font-medium transition active:scale-[0.97] ${
        size === 'lg' ? 'h-12 px-5 text-[16px]' : 'h-10 px-4 text-[15px]'
      } ${selected ? 'border-crust bg-crust text-white' : 'border-transparent bg-paper text-crust hover:border-line'}`}
    >
      {children}
    </button>
  );
}

/** De filterknop naast een zoekveld, met het aantal actieve filters. */
export function FilterButton({ open, active, onClick }: { open: boolean; active: number; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={t('Filters')}
      aria-expanded={open}
      onClick={onClick}
      className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-xl transition ${open || active ? 'bg-crust text-white' : 'bg-paper text-crust hover:bg-[#ece7de]'}`}
    >
      <SlidersHorizontal size={20} />
      {active > 0 && (
        <span className="absolute -top-1.5 -right-1.5 grid h-5 w-5 place-items-center rounded-full bg-wax text-[11px] font-bold text-white">{active}</span>
      )}
    </button>
  );
}

/** Het vlak dat de filterknop opent: wit met een rand, zodat de chips erin goed zichtbaar zijn. */
export function FilterPanel({ children }: { children: ReactNode }) {
  return (
    // Op een telefoon schuiven de chips zijwaarts; op een groot scherm is er plek en lopen ze door op een nieuwe regel.
    <div className="mt-2 space-y-4 rounded-card border border-line bg-white p-4 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:gap-y-4 lg:space-y-0 lg:[&_.chip-scroll]:mx-0 lg:[&_.chip-scroll]:flex-wrap lg:[&_.chip-scroll]:overflow-visible lg:[&_.chip-scroll]:px-0">
      {children}
    </div>
  );
}

export function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-sm font-medium text-muted">{label}</div>
      {children}
    </div>
  );
}

/** Sorteren als rij woorden; het gekozen woord staat op een vlakje. */
export function SortPills<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1" role="group" aria-label={t('Sorteer')}>
      {options.map((s) => (
        <button
          key={s.value}
          type="button"
          aria-pressed={value === s.value}
          onClick={() => onChange(s.value)}
          className={`h-8 rounded-lg px-3 text-sm font-medium transition ${value === s.value ? 'bg-paper text-crust' : 'text-muted hover:text-crust'}`}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}

/** Eén keuze uit chips; nogmaals tikken wist de keuze. */
export function ChipSelect<T extends string>({
  options,
  value,
  onChange,
  scroll,
}: {
  options: { value: T; label: string }[];
  value?: T;
  onChange: (v: T | undefined) => void;
  scroll?: boolean;
}) {
  return (
    <div className={`flex gap-2 ${scroll ? 'chip-scroll no-scrollbar -mx-4 overflow-x-auto px-4' : 'flex-wrap'}`}>
      {options.map((o) => (
        <Chip key={o.value} selected={value === o.value} onClick={() => onChange(value === o.value ? undefined : o.value)}>
          {o.label}
        </Chip>
      ))}
    </div>
  );
}

export function ChipMulti({
  options,
  value,
  onChange,
  label = (o) => o,
}: {
  options: string[];
  value: string[];
  onChange: (v: string[]) => void;
  /** Wat er op de chip staat; de waarde zelf blijft zoals hij is (bv. een Nederlands woord, vertaald getoond). */
  label?: (o: string) => string;
}) {
  const toggle = (o: string) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <Chip key={o} selected={value.includes(o)} onClick={() => toggle(o)}>
          {label(o)}
        </Chip>
      ))}
    </div>
  );
}

/** Schuif tussen twee polen. Zonder waarde is hij "niet ingevuld" en vaag weergegeven. */
export function ProfileSlider({
  left,
  right,
  value,
  onChange,
}: {
  left: string;
  right: string;
  value?: number;
  onChange: (v: number | undefined) => void;
}) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm text-muted">
        <span>{left}</span>
        <span>{right}</span>
      </div>
      <input
        type="range"
        min={1}
        max={5}
        step={0.5}
        value={value ?? 3}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerDown={() => value === undefined && onChange(3)}
        onDoubleClick={() => onChange(undefined)}
        className="h-8 w-full"
        data-leeg={value === undefined ? '' : undefined}
        style={{ '--pct': `${(((value ?? 3) - 1) / 4) * 100}%` } as CSSProperties}
        aria-label={t('{links} tot {rechts}', { links: left, rechts: right })}
      />
    </div>
  );
}

/** Alleen-lezen balk, zoals Vivino's smaakkenmerken. */
export function ProfileBar({ left, right, value }: { left: string; right: string; value: number }) {
  const pct = ((value - 1) / 4) * 100;
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-14 text-muted">{left}</span>
      <div className="relative h-2 flex-1 rounded-full bg-paper">
        <div
          className="absolute top-1/2 h-4 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full bg-wax"
          style={{ left: `${Math.min(Math.max(pct, 8), 92)}%` }}
        />
      </div>
      <span className="w-14 text-right text-muted">{right}</span>
    </div>
  );
}
