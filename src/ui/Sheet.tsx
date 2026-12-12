import { X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { t } from '../i18n';
import { cancel, currentRequest, finish, type Request, subscribe } from './ask';
import { Button, IconButton, Textarea } from './controls';

/**
 * Een blad dat van onderen inschuift (op een groot scherm: een venster in het midden). Esc of tikken naast het blad sluit het.
 * Vervangt de grijze vensters van de browser (confirm, prompt, alert), die het adres van de site tonen en niet bij de app passen.
 */
export function Sheet({ title, onClose, children, closeButton }: { title?: string; onClose: () => void; children: ReactNode; closeButton?: boolean }) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // [data-autofocus] krijgt de focus, anders het invoerveld of de eerste knop.
    const el = panel.current;
    (el?.querySelector<HTMLElement>('[data-autofocus]') ?? el?.querySelector<HTMLElement>('textarea, input, button'))?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[60] flex items-end bg-ink/40 lg:items-center lg:p-8" onClick={onClose}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? id : undefined}
        className="pb-safe mx-auto max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-[1.75rem] bg-cream shadow-[0_-8px_30px_rgb(0_0_0/0.12)] lg:rounded-[1.75rem]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Het grijze streepje bovenaan: herkenbaar als blad dat je weer wegschuift. */}
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-line lg:hidden" aria-hidden />
        {(title || closeButton) && (
          <div className="flex items-start justify-between gap-3 px-5 pt-4">
            {title && (
              <h2 id={id} className="pt-1 font-serif text-[21px] leading-snug text-crust">
                {title}
              </h2>
            )}
            {closeButton && (
              <IconButton label={t('Sluiten')} onClick={onClose} className="-mt-1 -mr-2">
                <X size={22} />
              </IconButton>
            )}
          </div>
        )}
        <div className="px-5 pt-2 pb-5">{children}</div>
      </div>
    </div>
  );
}

/** Toont de vraag van dit moment. Staat één keer in de app. */
export function AskHost() {
  const r = useSyncExternalStore(subscribe, currentRequest);
  if (!r) return null;
  return <AskSheet key={r.id} r={r} />;
}

function AskSheet({ r }: { r: Request }) {
  const [text, setText] = useState('');
  const close = () => {
    finish();
    cancel(r);
  };
  // Bij iets dat je niet terugdraait, staat de focus op Annuleer: Enter wist dan niets.
  const safe = (r.kind === 'confirm' || r.kind === 'prompt') && r.danger;
  const cancelButton = (
    <Button variant="ghost" className="w-full" onClick={close} data-autofocus={safe && r.kind === 'confirm' ? '' : undefined}>
      {t('Annuleer')}
    </Button>
  );

  if (r.kind === 'actions')
    return (
      <Sheet onClose={close}>
        <div className="space-y-2 pt-2">
          {r.actions.map((a, i) => (
            <Button
              key={a.label}
              variant="secondary"
              className={`w-full ${a.danger ? 'text-wax' : ''}`}
              onClick={() => {
                finish();
                r.done(i);
              }}
            >
              {a.icon}
              {a.label}
            </Button>
          ))}
          {cancelButton}
        </div>
      </Sheet>
    );

  return (
    <Sheet title={r.title} onClose={close}>
      {r.text && <p className="text-[15px] leading-relaxed whitespace-pre-line text-muted">{r.text}</p>}
      {r.kind === 'prompt' && (
        <Textarea className="mt-4" rows={3} maxLength={500} value={text} placeholder={r.placeholder} onChange={(e) => setText(e.target.value)} />
      )}
      <div className="mt-6 space-y-2">
        {r.kind === 'notice' ? (
          <Button
            className="w-full"
            onClick={() => {
              finish();
              r.done();
            }}
          >
            {t('Oké')}
          </Button>
        ) : (
          <>
            <Button
              variant={r.danger ? 'danger' : 'primary'}
              className="w-full"
              data-autofocus={r.kind === 'confirm' && !r.danger ? '' : undefined}
              onClick={() => {
                finish();
                if (r.kind === 'confirm') r.done(true);
                else r.done(text.trim());
              }}
            >
              {r.ok}
            </Button>
            {cancelButton}
          </>
        )}
      </div>
    </Sheet>
  );
}
