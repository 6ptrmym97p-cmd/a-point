import { ChartColumn, ChevronLeft, Heart, LayoutGrid, Plus, Store } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { IconButton } from './controls';

/**
 * Elk scherm gebruikt Page: dezelfde kop, marges en onderkant.
 * Met `footer` (bv. een Opslaan-knop) verdwijnt de tabbalk en staat de knop in de duimzone.
 */
export function Page({
  title,
  back,
  actions,
  footer,
  children,
  hero,
}: {
  title?: ReactNode;
  back?: boolean;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  hero?: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <div className="mx-auto min-h-dvh max-w-xl">
      <header className="pt-safe sticky top-0 z-20 bg-cream/90 backdrop-blur-md">
        <div className="flex h-14 items-center gap-1 px-2">
          {back ? (
            <IconButton label="Terug" onClick={() => navigate(-1)}>
              <ChevronLeft size={28} />
            </IconButton>
          ) : (
            <span className="w-2" />
          )}
          <h1 className="min-w-0 flex-1 truncate font-serif text-[22px] text-crust">{title}</h1>
          <div className="flex items-center">{actions}</div>
        </div>
      </header>
      {hero}
      <main className={`px-4 pt-2 ${footer ? 'pb-36' : 'pb-nav'}`}>{children}</main>
      {footer ? (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-cream/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-xl gap-3 px-4 py-3">{footer}</div>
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
      className={`rounded-card border border-line bg-paper shadow-[0_1px_2px_rgba(74,51,34,0.05)] ${onClick ? 'cursor-pointer active:scale-[0.99]' : ''} transition ${className}`}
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
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 backdrop-blur-md">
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
