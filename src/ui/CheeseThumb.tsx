import type { Cheese } from '../db/types';
import { useCoverPhoto, useObjectUrl } from '../lib/images';

const PALETTES: Record<string, string> = {
  hard: 'from-curd to-rind/60',
  halfhard: 'from-curd-soft to-curd',
  'witte-korst': 'from-paper to-curd-soft',
  'gewassen-korst': 'from-curd to-wax/50',
  blauw: 'from-curd-soft to-[#9aa6a8]',
  vers: 'from-paper to-cream',
};

/** Beeld van een kaas: omslagfoto als die er is, anders een warm vlak met de beginletter. */
export function CheeseThumb({ cheese, className = '' }: { cheese: Cheese; className?: string }) {
  const cover = useCoverPhoto(cheese.id);
  const url = useObjectUrl(cover?.blob);
  const palette = PALETTES[cheese.style ?? ''] ?? 'from-curd-soft to-curd';
  return (
    <div className={`relative grid place-items-center overflow-hidden bg-gradient-to-br ${palette} ${className}`}>
      {url ? (
        <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <span className="font-serif text-[2.5em] text-crust/40 select-none">{cheese.name.trim().charAt(0).toUpperCase()}</span>
      )}
    </div>
  );
}
