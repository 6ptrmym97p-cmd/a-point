import { formatRating } from '../lib/format';

/**
 * Score als ovaal kaasmerk: het caseïne-etiket dat op elke Hollandse kaas zit.
 * Klein op foto's (kaasplank), groot op de kaaspagina.
 */
export function ScoreMark({ value, size = 'sm', className = '' }: { value: number; size?: 'xs' | 'sm' | 'lg'; className?: string }) {
  const box = size === 'lg' ? 'h-16 min-w-24 px-4 text-[34px] border-2' : size === 'xs' ? 'h-6 min-w-10 px-1.5 text-[13px] border-[1.5px]' : 'h-8 min-w-12 px-2.5 text-[16px] border-2';
  return (
    <span
      className={`inline-flex items-center justify-center rounded-[50%] border-wax bg-white font-bold text-wax tracking-[-0.03em] ${box} ${className}`}
      aria-label={`${formatRating(value)} van 5`}
    >
      {formatRating(value)}
    </span>
  );
}
