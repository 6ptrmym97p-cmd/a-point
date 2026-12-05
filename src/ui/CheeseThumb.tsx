import { useState } from 'react';
import type { Cheese, Style } from '../db/types';
import { type CatalogImage, catalogImage, imageUrl } from '../lib/catalogImages';
import { useCoverPhoto, useObjectUrl } from '../lib/images';
import { CheeseArt } from './CheeseArt';

/** Vlak met foto, of anders een getekende punt kaas in de stijl van de kaas. */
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
        <CheeseArt style={style} className="w-[68%] max-w-56" />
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
