import { Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { db } from '../db/db';
import type { Photo, PhotoKind } from '../db/types';
import { addPhoto, useObjectUrl, usePhotos } from '../lib/images';
import { Button, ChipSelect } from './controls';
import { PhotoInput } from './PhotoInput';
import { t } from '../i18n';
import { ask } from './ask';

const KINDS: { value: PhotoKind; label: string }[] = [
  { value: 'kaas', get label() { return t('Kaas'); } },
  { value: 'etiket', get label() { return t('Etiket'); } },
  { value: 'korst', get label() { return t('Korst'); } },
];
const kindLabel = (k: PhotoKind) => KINDS.find((x) => x.value === k)!.label;

export function PhotoGallery({ cheeseId }: { cheeseId: string }) {
  const photos = usePhotos(cheeseId);
  const [kind, setKind] = useState<PhotoKind>('kaas');
  const [open, setOpen] = useState<Photo>();

  return (
    <div>
      {photos && photos.length > 0 && (
        <div className="no-scrollbar -mx-4 mb-3 flex gap-3 overflow-x-auto px-4">
          {photos.map((p) => (
            <Thumb key={p.id} photo={p} onClick={() => setOpen(p)} />
          ))}
        </div>
      )}
      <div className="mb-3">
        <ChipSelect options={KINDS} value={kind} onChange={(v) => setKind(v ?? 'kaas')} />
      </div>
      <PhotoInput compact onPhoto={(img) => addPhoto(cheeseId, kind, img)} />
      {open && <Lightbox photo={open} onClose={() => setOpen(undefined)} />}
    </div>
  );
}

function Thumb({ photo, onClick }: { photo: Photo; onClick: () => void }) {
  const url = useObjectUrl(photo.blob);
  return (
    <button type="button" onClick={onClick} className="relative h-28 w-28 shrink-0 overflow-hidden rounded-card border border-line bg-curd-soft">
      {url && <img src={url} alt={kindLabel(photo.kind)} className="h-full w-full object-cover" />}
      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-ink/60 px-2 py-0.5 text-[11px] font-medium text-white">{kindLabel(photo.kind)}</span>
    </button>
  );
}

function Lightbox({ photo, onClose }: { photo: Photo; onClose: () => void }) {
  const url = useObjectUrl(photo.blob);
  async function remove() {
    if (!(await ask({ title: t('Deze foto verwijderen?'), ok: t('Verwijderen'), danger: true }))) return;
    await db.photos.delete(photo.id);
    onClose();
  }
  return (
    <div className="pt-safe pb-safe fixed inset-0 z-50 flex flex-col bg-ink/95" onClick={onClose}>
      <div className="flex justify-end p-2">
        <button type="button" aria-label={t('Sluiten')} className="grid h-12 w-12 place-items-center rounded-full text-white">
          <X size={28} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center px-2">
        {url && <img src={url} alt="" className="max-h-full max-w-full rounded-xl object-contain" />}
      </div>
      <div className="flex justify-center p-4" onClick={(e) => e.stopPropagation()}>
        <Button variant="danger" size="md" onClick={remove}>
          <Trash2 size={18} /> {t('Verwijderen')}
        </Button>
      </div>
    </div>
  );
}
