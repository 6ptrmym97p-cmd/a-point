import { useEffect, useRef } from 'react';

/**
 * Zet dit onder een lange lijst: zodra je in de buurt van het einde scrolt, komt het volgende stuk erbij.
 * Zo scrol je in één keer door de hele lijst zonder "Meer tonen", terwijl er nooit honderden foto's tegelijk laden.
 * `shown` is het aantal getoonde items; bij elke verandering kijken we opnieuw of het einde nog in beeld is.
 */
export function LoadOnScroll({ shown, onMore }: { shown: number; onMore: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const more = useRef(onMore);
  useEffect(() => {
    more.current = onMore;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && more.current(), { rootMargin: '0px 0px 1200px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [shown]);
  return <div ref={ref} aria-hidden="true" className="h-px" />;
}
