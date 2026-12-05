import { useState } from 'react';
import type { Cheese, Style } from '../db/types';
import { type CatalogImage, catalogImage, imageUrl } from '../lib/catalogImages';
import { useCoverPhoto, useObjectUrl } from '../lib/images';

const PALETTES: Record<string, string> = {
  hard: 'from-curd to-rind/60',
  halfhard: 'from-curd-soft to-curd',
  'witte-korst': 'from-paper to-curd-soft',
  'gewassen-korst': 'from-curd to-wax/50',
  blauw: 'from-curd-soft to-[#9aa6a8]',
  vers: 'from-paper to-cream',
};

/** Vlak met foto, of anders een warm verloop met de beginletter. */
export function Thumb({
  name,
  style,
  src,
  className = '',
  large,
}: {
  name: string;
  style?: Style;
  src?: string;
  className?: string;
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const palette = PALETTES[style ?? ''] ?? 'from-curd-soft to-curd';
  return (
    <div className={`relative grid place-items-center overflow-hidden bg-gradient-to-br ${palette} ${className}`}>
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
        <span className="font-serif text-[2.5em] text-crust/40 select-none">{name.trim().charAt(0).toUpperCase()}</span>
      )}
    </div>
  );
}

/** Je eigen omslagfoto, anders de catalogusfoto (die dan naamsvermelding nodig heeft). */
export function useCheeseImage(cheese: Cheese, large?: boolean): { src?: string; credit?: CatalogImage } {
  const cover = useCoverPhoto(cheese.id);
  const own = useObjectUrl(cover?.blob);
  if (own) return { src: own };
  const img = catalogImage(cheese.catalogId, cheese.name);
  return img ? { src: imageUrl(img, large ? 640 : 320), credit: img } : {};
}

export function CheeseThumb({ cheese, className = '', large }: { cheese: Cheese; className?: string; large?: boolean }) {
  const { src } = useCheeseImage(cheese, large);
  return <Thumb key={src} name={cheese.name} style={cheese.style} src={src} className={className} large={large} />;
}
