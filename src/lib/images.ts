import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { alive, create, db } from '../db/db';
import type { Photo, PhotoKind } from '../db/types';

const MAX_SIDE = 1600;
const QUALITY = 0.8;

export interface Compressed {
  blob: Blob;
  width: number;
  height: number;
}

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      // Moderne browsers draaien de foto volgens de EXIF-oriëntatie.
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // Valt terug op <img>, bv. bij HEIC in oudere browsers.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Verkleint naar maximaal 1600 px aan de lange kant en slaat op als JPEG. */
export async function compressImage(file: Blob): Promise<Compressed> {
  const src = await decode(file);
  const w0 = src.width;
  const h0 = src.height;
  const scale = Math.min(1, MAX_SIDE / Math.max(w0, h0));
  const width = Math.round(w0 * scale);
  const height = Math.round(h0 * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(src, 0, 0, width, height);
  if ('close' in src) src.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Kon de foto niet comprimeren'))), 'image/jpeg', QUALITY),
  );
  return { blob, width, height };
}

export async function addPhoto(cheeseId: string, kind: PhotoKind, img: Compressed): Promise<Photo> {
  return create(db.photos, { ownerType: 'cheese', ownerId: cheeseId, kind, ...img });
}

export function useObjectUrl(blob?: Blob): string | undefined {
  const [made, setMade] = useState<{ blob: Blob; url: string }>();
  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    // Een object-URL is een bron buiten React: maken en weer vrijgeven hoort in een effect.
    // oxlint-disable-next-line react/set-state-in-effect
    setMade({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return blob && made?.blob === blob ? made.url : undefined;
}

export function usePhotos(ownerId?: string): Photo[] | undefined {
  return useLiveQuery(
    async () => (ownerId ? alive(await db.photos.where('ownerId').equals(ownerId).sortBy('createdAt')) : []),
    [ownerId],
  );
}

/** Omslagfoto: de eerste foto van de kaas zelf, anders de eerste foto. */
export function useCoverPhoto(ownerId: string): Photo | undefined {
  const photos = usePhotos(ownerId);
  return photos?.find((p) => p.kind === 'kaas') ?? photos?.[0];
}
