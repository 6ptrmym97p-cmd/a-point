import { ChartColumn, ChevronLeft, Heart, LayoutGrid, Plus, Settings, Store } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { IconButton } from './controls';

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
}: {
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
        <header className="pt-safe sticky top-0 z-20 bg-cream/90 backdrop-blur-md">
          <div className="flex h-14 items-center gap-1 px-2 lg:h-20 lg:px-8">
            {back ? (
              <IconButton label="Terug" onClick={() => navigate(-1)}>
                <ChevronLeft size={28} />
              </IconButton>
            ) : (
              <span className="w-2 lg:hidden" />
            )}
            <h1 className="min-w-0 flex-1 truncate font-serif text-[22px] text-crust lg:text-[34px] lg:tracking-[-0.01em]">{title}</h1>
            <div className="flex items-center">{actions}</div>
          </div>
        </header>
        {hero}
        <main className={`px-4 pt-2 lg:px-8 ${footer ? 'pb-36 lg:pb-32' : 'pb-nav lg:pb-16'}`}>{children}</main>
      </div>
      {footer ? (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-cream/95 backdrop-blur-md lg:left-64">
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

export function Card({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className={`rounded-card border border-line bg-paper shadow-[0_1px_2px_rgba(74,51,34,0.05)] ${onClick ? 'cursor-pointer hover:border-rind/40 active:scale-[0.99]' : ''} transition ${className}`}
    >
      {children}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 grid h-20 w-20 place-items-center rounded-full bg-curd-soft text-rind">{icon}</div>
      <h2 className="font-serif text-2xl text-crust">{title}</h2>
      {text && <p className="mt-2 max-w-xs text-muted">{text}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Pill({ children, tone = 'curd' }: { children: ReactNode; tone?: 'curd' | 'herb' | 'wax' | 'line' }) {
  const tones = {
    curd: 'bg-curd-soft text-crust',
    herb: 'bg-herb/12 text-herb',
    wax: 'bg-wax/10 text-wax',
    line: 'border border-line text-muted',
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[13px] font-medium ${tones[tone]}`}>{children}</span>;
}

const NAV = [
  { to: '/', label: 'Kaasplank', icon: LayoutGrid },
  { to: '/kaasboeren', label: 'Kaasboeren', icon: Store },
  { to: '/verlanglijst', label: 'Verlanglijst', icon: Heart },
  { to: '/statistiek', label: 'Jouw smaak', icon: ChartColumn },
];

/** Desktop: merknaam, grote toevoegknop en de vier hoofdplekken. */
function SideNav() {
  const navigate = useNavigate();
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line bg-paper px-4 py-6 lg:flex">
      <NavLink to="/" className="flex items-center gap-3 px-3">
        <img src="favicon.svg" alt="" className="h-10 w-10" />
        <span className="font-serif text-[28px] leading-none text-crust">à point</span>
      </NavLink>
      <button
        type="button"
        onClick={() => navigate('/nieuw')}
        className="mt-8 flex h-12 items-center justify-center gap-2 rounded-full bg-wax text-[16px] font-semibold text-paper transition hover:bg-wax-dark active:scale-[0.98]"
      >
        <Plus size={22} strokeWidth={2.4} /> Kaas toevoegen
      </button>
      <nav className="mt-6 flex flex-col gap-1">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === '/'}
            className={({ isActive }) =>
              `flex h-12 items-center gap-3 rounded-xl px-3 text-[16px] font-medium transition ${
                isActive ? 'bg-curd-soft text-crust' : 'text-muted hover:bg-cream hover:text-crust'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <n.icon size={22} strokeWidth={1.8} className={isActive ? 'text-wax' : ''} />
                {n.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <NavLink
        to="/instellingen"
        className={({ isActive }) =>
          `mt-auto flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] transition ${isActive ? 'bg-curd-soft text-crust' : 'text-muted hover:bg-cream hover:text-crust'}`
        }
      >
        <Settings size={20} strokeWidth={1.8} /> Instellingen
      </NavLink>
    </aside>
  );
}

function BottomNav() {
  const navigate = useNavigate();
  const item = (n: (typeof NAV)[number]) => (
    <NavLink
      key={n.to}
      to={n.to}
      end={n.to === '/'}
      className={({ isActive }) =>
        `flex flex-1 flex-col items-center gap-0.5 pt-2 text-[11px] font-medium ${isActive ? 'text-wax' : 'text-muted'}`
      }
    >
      <n.icon size={24} strokeWidth={1.8} />
      {n.label}
    </NavLink>
  );
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 backdrop-blur-md lg:hidden">
      <div className="mx-auto flex h-16 max-w-xl items-start">
        {item(NAV[0])}
        {item(NAV[1])}
        <div className="flex flex-1 justify-center">
          <button
            type="button"
            aria-label="Kaas toevoegen"
            onClick={() => navigate('/nieuw')}
            className="-mt-6 grid h-16 w-16 place-items-center rounded-full bg-wax text-paper shadow-lg shadow-wax/30 ring-4 ring-cream active:scale-95 active:bg-wax-dark"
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
