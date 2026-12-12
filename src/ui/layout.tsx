import { ChevronLeft, ChevronRight, CircleUserRound, Compass, Heart, LayoutGrid, type LucideIcon, Plus, UsersRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { t } from '../i18n';
import { supabase } from '../lib/community';
import { useUnread } from '../lib/unread';
import { IconButton } from './controls';
import { LanguageButton } from './LanguageSwitch';
import { Wordmark } from './Logo';

/**
 * Elk scherm gebruikt Page: dezelfde kop, marges en onderkant.
 * Op de telefoon: tabbalk onderin, of met `footer` (bv. Opslaan) de knop in de duimzone.
 * Op desktop: vaste zijbalk links, de footer als balk onder de inhoud.
 * `wide` voor overzichten (raster, lijsten); formulieren en detail blijven smal en leesbaar.
 */
export function Page({
  title,
  back,
  actions,
  footer,
  children,
  hero,
  wide,
  brand,
}: {
  /** Op de telefoon het logo in de kopbalk; de titel is er dan alleen voor schermlezers (op desktop staat het logo links). */
  brand?: boolean;
  title?: ReactNode;
  back?: boolean;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  hero?: ReactNode;
  wide?: boolean;
}) {
  const navigate = useNavigate();
  const width = wide ? 'max-w-xl sm:max-w-3xl lg:max-w-6xl' : 'max-w-xl lg:max-w-3xl';
  return (
    <div className="min-h-dvh lg:pl-64">
      <SideNav />
      <div className={`mx-auto ${width}`}>
        <header className="pt-safe sticky top-0 z-20 bg-white/90 backdrop-blur-md">
          <div className="flex h-14 items-center gap-1 px-2 lg:h-20 lg:px-8">
            {back ? (
              <IconButton label={t('Terug')} onClick={() => navigate(-1)}>
                <ChevronLeft size={28} />
              </IconButton>
            ) : (
              <span className="w-2 lg:hidden" />
            )}
            {brand && (
              <Link to="/" aria-label="à point" className="mr-auto px-1 lg:hidden">
                <Wordmark />
              </Link>
            )}
            {title ? (
              <h1
                className={`min-w-0 flex-1 truncate font-serif text-[22px] text-crust lg:text-[34px] lg:tracking-[-0.01em] ${brand ? 'max-lg:sr-only' : ''}`}
              >
                {title}
              </h1>
            ) : (
              <span className="flex-1" />
            )}
            <div className="flex items-center">{actions}</div>
          </div>
        </header>
        {hero}
        <main className={`px-4 pt-2 lg:px-8 ${footer ? 'pb-36 lg:pb-32' : 'pb-nav lg:pb-16'}`}>{children}</main>
      </div>
      {footer ? (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur-md lg:left-64">
          <div className={`mx-auto flex gap-3 px-4 py-3 lg:justify-end lg:px-8 lg:py-4 ${width} lg:[&>*]:flex-none lg:[&>*]:min-w-44`}>{footer}</div>
        </div>
      ) : (
        <BottomNav />
      )}
    </div>
  );
}

export function Section({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-7 first:mt-2">
      {(title || action) && (
        <div className="mb-3 flex items-end justify-between gap-3">
          {title && <h2 className="font-serif text-xl text-crust">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Een gegroepeerde lijst, zoals Instellingen op iOS: één vlak, rijen gescheiden door een dunne lijn. */
export function List({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`overflow-hidden rounded-card bg-paper ${className}`}>{children}</div>;
}

/**
 * Een rij in een List: een link (`to`), een knop (`onClick`) of alleen inhoud (`trailing`, bv. een schakelaar).
 * Met `to` of `onClick` rechts een pijltje, tenzij `trailing` iets anders geeft.
 */
export function ListRow({
  to,
  onClick,
  icon,
  title,
  detail,
  trailing,
  danger,
  id,
}: {
  to?: string;
  onClick?: () => void;
  icon?: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  trailing?: ReactNode;
  danger?: boolean;
  /** Voor aria-labelledby van een schakelaar in `trailing`. */
  id?: string;
}) {
  const body = (
    <>
      {icon && <span className={`shrink-0 [&_svg]:h-[22px] [&_svg]:w-[22px] ${danger ? 'text-wax' : 'text-crust'}`}>{icon}</span>}
      <span className="flex min-w-0 flex-1 items-center gap-3 border-t border-line py-3.5 pr-4 group-first:border-t-0">
        <span className="min-w-0 flex-1">
          <span id={id} className={`block font-medium ${danger ? 'text-wax' : 'text-crust'}`}>
            {title}
          </span>
          {detail && <span className="block text-sm text-muted">{detail}</span>}
        </span>
        {trailing ?? ((to || onClick) && <ChevronRight size={20} className="shrink-0 text-muted" />)}
      </span>
    </>
  );
  const cls = 'group flex min-h-14 w-full items-center gap-3 pl-4 text-left';
  if (to)
    return (
      <Link to={to} className={`${cls} transition hover:bg-[#ece7de] active:bg-[#ece7de]`}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={`${cls} transition hover:bg-[#ece7de] active:bg-[#ece7de]`}>
        {body}
      </button>
    );
  return <div className={cls}>{body}</div>;
}

export function Card({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className={`rounded-card bg-paper ${onClick ? 'cursor-pointer hover:bg-[#ece7de] active:scale-[0.99]' : ''} transition ${className}`}
    >
      {children}
    </div>
  );
}

export function EmptyState({ icon, title, text, grap, action }: { icon: ReactNode; title: string; text?: string; grap?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {/* Een pictogram klein; een kaastekening (art) op ware grootte. */}
      <div className="mb-3 text-muted [&_svg:not(.art)]:h-7 [&_svg:not(.art)]:w-7">{icon}</div>
      <h2 className="font-serif text-[22px] text-crust">{title}</h2>
      {text && <p className="mt-2 max-w-xs text-muted">{text}</p>}
      {grap && <p className="mt-2 max-w-xs text-muted">{grap}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Pill({ children, tone = 'curd' }: { children: ReactNode; tone?: 'curd' | 'herb' | 'wax' | 'line' }) {
  const tones = {
    curd: 'bg-paper text-crust',
    herb: 'bg-herb/12 text-herb',
    wax: 'bg-wax/10 text-wax',
    line: 'border border-line text-muted',
  };
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[13px] font-medium ${tones[tone]}`}>{children}</span>;
}

/**
 * De hoofdplekken, op de telefoon (tabbalk) en desktop (zijbalk) hetzelfde, zoals bij Vivino:
 * Ontdekken (alle kazen en makers), Proevers (het sociale deel), de plus, Mijn kazen (wat jij proefde, je verlanglijst en
 * je kaasboeren) en Profiel (jij, jouw smaak, je account). Zonder gedeelde recensies is er geen Proevers.
 */
const NAV: { to: string; label: string; icon: LucideIcon; match: RegExp }[] = [
  { to: '/', get label() { return t('Ontdekken'); }, icon: Compass, match: /^\/($|catalogus\/|maker\/|aanvullen)/ },
  ...(supabase ? [{ to: '/proevers', get label() { return t('Proevers'); }, icon: UsersRound, match: /^\/proever/ }] : []),
  { to: '/plank', get label() { return t('Mijn kazen'); }, icon: LayoutGrid, match: /^\/(plank|kaas\/|proef\/|aankoop\/|kaasboer|nieuw|stinkertje)/ },
  ...(supabase ? [] : [{ to: '/plank?tab=verlanglijst', get label() { return t('Verlanglijst'); }, icon: Heart, match: /^$/ }]),
  { to: '/profiel', get label() { return t('Profiel'); }, icon: CircleUserRound, match: /^\/(profiel|account|statistiek|over|aanvullingen|beheer|meldingen)/ },
];

/** Bolletje met het aantal nieuwe meldingen, bij Profiel. */
function Badge({ to }: { to: string }) {
  const unread = useUnread();
  if (to !== '/profiel' || !unread) return null;
  return (
    <span className="absolute -top-1 left-[calc(50%+4px)] grid h-[18px] min-w-[18px] place-items-center rounded-full bg-wax px-1 text-[11px] leading-none font-semibold text-white lg:static lg:ml-auto">
      {unread > 9 ? '9+' : unread}
      <span className="sr-only"> {t('nieuwe meldingen')}</span>
    </span>
  );
}

/** Bij welke hoofdplek hoort dit scherm? Een kaaspagina hoort bij Mijn kazen, een makerpagina bij Ontdekken. */
function useSection(): string | undefined {
  const { pathname } = useLocation();
  return NAV.find((n) => n.match.test(pathname))?.to;
}

/** Tabs boven een overzicht (kaasplank, proevers). De keuze staat in de URL, zodat terug en delen werken. */
export function Tabs<K extends string>({ tabs, value, onChange }: { tabs: { key: K; label: string }[]; value: K; onChange: (key: K) => void }) {
  return (
    // Past het op een heel smalle telefoon niet, dan schuift alleen deze rij; de lijn eronder is een schaduw, zodat de
    // rode streep van de gekozen tab er niet afgeknipt wordt.
    <div className="no-scrollbar mb-4 flex gap-5 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-line)] sm:gap-6">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          aria-pressed={value === t.key}
          onClick={() => onChange(t.key)}
          className={`h-11 shrink-0 border-b-2 text-[15px] font-semibold whitespace-nowrap transition sm:text-[16px] ${value === t.key ? 'border-wax text-crust' : 'border-transparent text-muted hover:text-crust'}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Desktop: merknaam, grote knop voor een nieuwe proefnotitie en de hoofdplekken. */
function SideNav() {
  const navigate = useNavigate();
  const section = useSection();
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line bg-white px-4 py-6 lg:flex">
      <NavLink to="/" aria-label="à point" className="px-3">
        <Wordmark size="lg" />
      </NavLink>
      <button
        type="button"
        onClick={() => navigate('/nieuw')}
        className="mt-8 flex h-12 items-center justify-center gap-2 rounded-xl bg-wax text-[16px] font-semibold text-white transition hover:bg-wax-dark active:scale-[0.98]"
      >
        <Plus size={22} strokeWidth={2.4} /> {t('Nieuwe proefnotitie')}
      </button>
      <nav className="mt-6 flex flex-col gap-1">
        {NAV.map((n) => {
          const active = section === n.to;
          return (
            <Link
              key={n.to}
              to={n.to}
              aria-current={active ? 'page' : undefined}
              className={`flex h-12 items-center gap-3 rounded-xl px-3 text-[16px] font-medium transition ${
                active ? 'bg-paper text-crust' : 'text-muted hover:bg-paper hover:text-crust'
              }`}
            >
              <n.icon size={22} strokeWidth={1.8} className={active ? 'text-wax' : ''} />
              {n.label}
              <Badge to={n.to} />
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto px-3">
        <LanguageButton full className="-ml-2" />
        <p className="mt-1 text-[13px] leading-relaxed text-muted">
          <NavLink to="/over" className="hover:text-crust">
            {t('Over à point')}
          </NavLink>
          {' · '}
          <NavLink to="/over/privacy" className="hover:text-crust">
            {t('Privacy')}
          </NavLink>
          {' · '}
          <NavLink to="/over/bronnen" className="hover:text-crust">
            {t('Bronnen')}
          </NavLink>
        </p>
      </div>
    </aside>
  );
}

function BottomNav() {
  const navigate = useNavigate();
  const section = useSection();
  const item = (n: (typeof NAV)[number] | undefined) =>
    n ? (
      <Link
        key={n.to}
        to={n.to}
        aria-current={section === n.to ? 'page' : undefined}
        className={`flex flex-1 flex-col items-center gap-0.5 pt-2 text-[11px] font-medium ${section === n.to ? 'text-wax' : 'text-muted'}`}
      >
        <span className="relative w-full">
          <n.icon size={24} strokeWidth={1.8} className="mx-auto" />
          <Badge to={n.to} />
        </span>
        {n.label}
      </Link>
    ) : (
      <span className="flex-1" />
    );
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur-md lg:hidden">
      <div className="mx-auto flex h-16 max-w-xl items-start">
        {item(NAV[0])}
        {item(NAV[1])}
        <div className="flex flex-1 justify-center">
          <button
            type="button"
            aria-label={t('Nieuwe proefnotitie')}
            onClick={() => navigate('/nieuw')}
            className="-mt-5 grid h-14 w-14 place-items-center rounded-2xl bg-wax text-white ring-4 ring-white active:scale-95 active:bg-wax-dark"
          >
            <Plus size={32} strokeWidth={2.4} />
          </button>
        </div>
        {item(NAV[2])}
        {item(NAV[3])}
      </div>
    </nav>
  );
}

/** Links naar andere sites als één rustige regel ("Meer op TasteAtlas · Wikidata"), geen rij knoppen. */
export function LinkLine({ links, lead, className = '' }: { links: { label: string; href: string }[]; lead?: string; className?: string }) {
  if (links.length === 0) return null;
  return (
    <p className={`text-[14px] leading-relaxed text-muted ${className}`}>
      {lead && `${lead} `}
      {links.map((l, i) => (
        <span key={l.label}>
          <a
            href={l.href}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-crust underline decoration-line decoration-1 underline-offset-4 hover:decoration-crust"
          >
            {l.label}
          </a>
          {i < links.length - 1 && <span aria-hidden> · </span>}
        </span>
      ))}
    </p>
  );
}
