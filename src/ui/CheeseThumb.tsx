import type { Cheese } from '../db/types';

const PALETTES: Record<string, string> = {
  hard: 'from-curd to-rind/60',
  halfhard: 'from-curd-soft to-curd',
  'witte-korst': 'from-paper to-curd-soft',
  'gewassen-korst': 'from-curd to-wax/50',
  blauw: 'from-curd-soft to-[#9aa6a8]',
  vers: 'from-paper to-cream',
};

/** Vierkant beeld van een kaas: foto als die er is, anders een warm vlak met de beginletter. */
export function CheeseThumb({ cheese, className = '' }: { cheese: Cheese; className?: string }) {
  const palette = PALETTES[cheese.style ?? ''] ?? 'from-curd-soft to-curd';
  return (
    <div className={`relative grid place-items-center overflow-hidden bg-gradient-to-br ${palette} ${className}`}>
      <span className="font-serif text-[2.5em] text-crust/40 select-none">{cheese.name.trim().charAt(0).toUpperCase()}</span>
    </div>
  );
}
