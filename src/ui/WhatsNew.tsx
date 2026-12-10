import { Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { db, getSetting, setSetting } from '../db/db';
import { type Release, releaseItems, unseenReleases, VERSION } from '../lib/version';
import { Button, IconButton } from './controls';
import { t } from '../i18n';

const KEY = 'lastSeenVersion';

/** Na een update één keer laten zien wat er nieuw is. Nieuwe gebruikers krijgen niets te zien. */
export function WhatsNew() {
  const [releases, setReleases] = useState<Release[]>([]);

  useEffect(() => {
    let live = true;
    (async () => {
      const seen = await getSetting<string>(KEY, '');
      if (!seen) {
        // Wie al kazen had vóór deze melding bestond, krijgt de laatste wijzigingen nog te zien.
        const hasData = (await db.cheeses.count()) > 0;
        if (!hasData) return setSetting(KEY, VERSION);
      }
      const fresh = unseenReleases(seen || '0.8.0');
      // Eenmaal getoond is gezien: meteen onthouden, ook als iemand de app sluit zonder op Fijn te tikken.
      await setSetting(KEY, VERSION);
      if (live && fresh.length) setReleases(fresh.slice(0, 2));
    })();
    return () => {
      live = false;
    };
  }, []);

  if (!releases.length) return null;
  const close = () => setReleases([]);

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-ink/40 lg:items-center lg:p-8" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wat-is-nieuw"
        className="pb-safe mx-auto max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-t-[1.75rem] bg-cream lg:rounded-[1.75rem]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 pt-4">
          <h2 id="wat-is-nieuw" className="flex items-center gap-2 font-serif text-2xl text-crust">
            <Sparkles size={22} className="text-curd" /> {t('Nieuw in à point')}
          </h2>
          <IconButton label={t('Sluiten')} onClick={close}>
            <X size={24} />
          </IconButton>
        </div>
        <div className="px-4 pt-1 pb-4">
          {releases.map((r) => (
            <section key={r.version} className="mt-3">
              <h3 className="text-sm font-medium text-muted">{t('Versie {v}', { v: r.version })}</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] text-crust">
                {releaseItems(r).map((it) => (
                  <li key={it}>{it}</li>
                ))}
              </ul>
            </section>
          ))}
          <Button className="mt-6 w-full" onClick={close}>
            {t('Fijn')}
          </Button>
        </div>
      </div>
    </div>
  );
}
