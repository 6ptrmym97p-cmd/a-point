import type { Age } from '../lib/age';
import { formatAge, ripenessClass } from '../lib/age';

/** Leeftijd bij het eten, altijd met de herkomst (exact of afgeleid) en bij Goudse kaas de rijpingsklasse. */
export function AgeBadge({ age, gouda, prefix }: { age?: Age; gouda?: boolean; prefix?: string }) {
  if (!age) return <span className="text-sm text-muted">Leeftijd onbekend</span>;
  const cls = gouda ? ripenessClass(age.days) : undefined;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px]">
      <span className="font-semibold text-crust">
        {prefix}
        {formatAge(age.days)}
      </span>
      {cls && <span className="rounded-full bg-curd px-2 py-0.5 text-[13px] font-medium text-crust">{cls}</span>}
      <span
        className={`rounded-full px-2 py-0.5 text-[12px] font-medium ${age.exact ? 'bg-herb/12 text-herb' : 'border border-line text-muted'}`}
        title={age.exact ? 'Berekend uit de productiedatum' : 'Afgeleid uit de opgegeven leeftijd bij aankoop'}
      >
        {age.exact ? 'exact' : 'afgeleid'}
      </span>
    </span>
  );
}
