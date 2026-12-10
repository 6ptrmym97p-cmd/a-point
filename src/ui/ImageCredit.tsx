import { Info } from 'lucide-react';
import { useState } from 'react';
import { type CatalogImage, imagePage } from '../lib/catalogImages';
import { t } from '../i18n';

/**
 * Naamsvermelding van een Commons-foto, weggestopt achter een i-knopje rechtsonder op de foto.
 * De licentie (meestal CC BY-SA) eist dat de maker vindbaar is; verbergen achter één tik mag.
 * Zet dit binnen een `relative` omhulsel rond de foto.
 */
export function ImageCredit({ img }: { img: CatalogImage }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={t('Fotobron')}
        aria-expanded={open}
        onClick={(e) => (e.stopPropagation(), setOpen((v) => !v))}
        className="absolute right-2 bottom-2 grid h-8 w-8 place-items-center rounded-full bg-ink/40 text-white backdrop-blur-sm transition hover:bg-ink/60"
      >
        <Info size={16} />
      </button>
      {open && (
        <p className="absolute top-full left-0 z-10 mt-1.5 w-max max-w-[min(300px,85vw)] rounded-xl bg-ink/85 px-3 py-2 text-[13px] text-white shadow-lg">
          {t('Foto:')}{' '}
          <a href={imagePage(img)} target="_blank" rel="noreferrer" className="underline">
            {img.a}
          </a>
          , {img.l}{t(', via Wikimedia Commons')}
        </p>
      )}
    </>
  );
}
