import { type CatalogImage, imagePage } from '../lib/catalogImages';

export function ImageCredit({ img, className = '' }: { img: CatalogImage; className?: string }) {
  return (
    <p className={`text-[12px] text-muted ${className}`}>
      Foto:{' '}
      <a href={imagePage(img)} target="_blank" rel="noreferrer" className="underline">
        {img.a}
      </a>
      , {img.l}, via Wikimedia Commons
    </p>
  );
}
