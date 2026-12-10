import { Camera, Image as ImageIcon, Loader2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { type Compressed, compressImage } from '../lib/images';
import { t } from '../i18n';

/** Twee grote knoppen: camera (capture) of fotobibliotheek. Levert een verkleinde foto op. */
export function PhotoInput({ onPhoto, compact }: { onPhoto: (img: Compressed) => void; compact?: boolean }) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function handle(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(undefined);
    try {
      onPhoto(await compressImage(file));
    } catch {
      setError(t('Deze foto kon ik niet openen.'));
    } finally {
      setBusy(false);
    }
  }

  const btn = `flex flex-1 items-center justify-center gap-2 rounded-card border border-dashed border-crust/20 bg-white font-semibold text-crust active:bg-paper ${compact ? 'h-12 text-[15px]' : 'h-20 text-[16px]'}`;
  return (
    <div>
      <div className="flex gap-3">
        <button type="button" className={btn} onClick={() => cameraRef.current?.click()} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" size={22} /> : <Camera size={22} />} {t('Foto maken')}
        </button>
        <button type="button" className={btn} onClick={() => libraryRef.current?.click()} disabled={busy}>
          <ImageIcon size={22} /> {t('Uit album')}
        </button>
      </div>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={handle} />
      <input ref={libraryRef} type="file" accept="image/*" hidden onChange={handle} />
      {error && <p className="mt-2 text-sm text-wax">{error}</p>}
    </div>
  );
}
