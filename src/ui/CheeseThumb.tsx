import { useState } from 'react';
import type { Cheese, Rind, Style } from '../db/types';
import { CheeseArt } from './CheeseArt';
import { useCheeseImage } from './hooks';

/** Vlak met foto, of anders een getekende punt kaas in de stijl van de kaas. */
export function Thumb({
  name,
  style,
  rind,
  src,
  className = '',
  large,
}: {
  name: string;
  style?: Style;
  rind?: Rind;
  src?: string;
  className?: string;
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`relative grid place-items-center overflow-hidden bg-paper ${className}`} role="img" aria-label={name}>
      {src && !failed ? (
        <img
          src={src}
          alt=""
          loading={large ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <CheeseArt style={style} rind={rind} className="w-[68%] max-w-56" />
      )}
    </div>
  );
}

export function CheeseThumb({ cheese, className = '', large }: { cheese: Cheese; className?: string; large?: boolean }) {
  const { src } = useCheeseImage(cheese, large);
  return <Thumb key={src} name={cheese.name} style={cheese.style} rind={cheese.rind} src={src} className={className} large={large} />;
}
