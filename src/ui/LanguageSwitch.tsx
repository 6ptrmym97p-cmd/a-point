import { Globe } from 'lucide-react';
import { lang, LANGS, setLang } from '../i18n';

/** Klein: één knop naar de andere taal (NL of EN). Komen er meer talen, dan wordt het hier een keuzelijst. */
export function LanguageButton({ className = '', full }: { className?: string; /** Met wereldbol en de naam van de taal (zijbalk). */ full?: boolean }) {
  const next = LANGS.find((l) => l.code !== lang)!;
  if (full)
    return (
      <button
        type="button"
        lang={next.code}
        onClick={() => setLang(next.code)}
        className={`inline-flex h-10 items-center gap-2 rounded-lg px-2 text-[14px] font-medium text-muted transition hover:bg-paper hover:text-crust ${className}`}
      >
        <Globe size={17} aria-hidden /> {next.label}
      </button>
    );
  return (
    <button
      type="button"
      lang={next.code}
      aria-label={next.label}
      title={next.label}
      onClick={() => setLang(next.code)}
      className={`grid h-11 min-w-11 place-items-center rounded-full px-2 text-[14px] font-semibold tracking-wide text-muted transition hover:bg-paper hover:text-crust ${className}`}
    >
      {next.code.toUpperCase()}
    </button>
  );
}

/** Voor Profiel: alle talen naast elkaar. */
export function LanguagePicker() {
  return (
    <div className="inline-flex rounded-xl bg-paper p-1">
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          lang={l.code}
          aria-pressed={l.code === lang}
          onClick={() => setLang(l.code)}
          className={`h-9 rounded-lg px-4 text-[15px] font-semibold transition ${l.code === lang ? 'bg-white text-crust shadow-sm' : 'text-muted hover:text-crust'}`}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
