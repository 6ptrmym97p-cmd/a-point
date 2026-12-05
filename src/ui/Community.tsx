import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, PencilLine, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../db/db';
import type { Cheese, MakerKind, MilkAnimal, Style } from '../db/types';
import { communityEnabled } from '../lib/community';
import { resolveCatalogId } from '../lib/details';
import type { ContributionStatus } from '../lib/community/merge';
import { milkLabel, styleLabel } from '../lib/labels';
import { KIND_LABEL, makerById } from '../lib/makers';
import { Pill } from './layout';

/** Een rustige link naar aanvullen; alleen als de gedeelde catalogus aanstaat. */
export function SuggestLink({ to, children }: { to: string; children: ReactNode }) {
  const navigate = useNavigate();
  if (!communityEnabled) return null;
  return (
    <button
      type="button"
      onClick={() => navigate(to)}
      className="flex items-center gap-2 py-2 text-left text-[15px] font-medium text-crust underline-offset-4 hover:underline"
    >
      <PencilLine size={17} className="shrink-0 text-muted" /> {children}
    </button>
  );
}

/** Naamsvermelding voor wat gebruikers aanvulden. */
export function CommunityCredit({ kind }: { kind?: 'nieuw' | 'aangevuld' }) {
  if (!kind) return null;
  return (
    <p className="mt-6 flex items-center gap-1.5 text-[13px] text-muted">
      <Users size={14} /> {kind === 'nieuw' ? 'Toegevoegd' : 'Aangevuld'} door gebruikers van à point (CC0).
    </p>
  );
}

/** Op de pagina van een eigen kaas die niet in de catalogus staat: deel hem met iedereen. */
export function ShareCheeseCard({ cheese }: { cheese: Cheese }) {
  const navigate = useNavigate();
  const shared = useLiveQuery(async () => (await db.myContributions.toArray()).some((m) => m.cheeseId === cheese.id), [cheese.id]);
  if (!communityEnabled || shared !== false) return null;
  // Alleen voor kazen die echt nergens staan: niet gekoppeld en ook niet op naam te vinden (zoals een losse 'Comté').
  if (resolveCatalogId(cheese.catalogId, cheese.name)) return null;
  return (
    <button
      type="button"
      onClick={() => navigate(`/aanvullen?wat=kaas&van=${encodeURIComponent(cheese.id)}`)}
      className="mt-7 flex w-full items-center gap-3 rounded-card bg-curd px-4 py-3.5 text-left text-crust transition hover:brightness-[0.98] active:scale-[0.99]"
    >
      <Users size={22} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold">Zet deze kaas in de catalogus</span>
        <span className="block text-[14px]">Dan vinden anderen hem ook. Alleen naam, maker en kenmerken; je scores en notities blijven van jou.</span>
      </span>
      <ChevronRight size={20} className="shrink-0" />
    </button>
  );
}

export const FIELD_LABEL: Record<string, string> = {
  name: 'Naam',
  makerId: 'Maker',
  kind: 'Soort huis',
  place: 'Plaats',
  region: 'Streek of provincie',
  country: 'Land',
  web: 'Website',
  milkAnimal: 'Melk',
  style: 'Soort kaas',
  raw: 'Rauwe melk',
  pdo: 'Beschermde naam (BOB/AOP)',
  isGouda: 'Goudse kaas',
  soort: 'Versie van',
};

/** Een veldwaarde zoals een mens hem leest. */
export function showValue(field: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return 'leeg';
  if (typeof v === 'boolean') return v ? 'ja' : 'nee';
  if (field === 'milkAnimal') return milkLabel(v as MilkAnimal) ?? String(v);
  if (field === 'style') return styleLabel(v as Style) ?? String(v);
  if (field === 'kind') return KIND_LABEL[v as MakerKind] ?? String(v);
  if (field === 'makerId') return makerById(String(v))?.name ?? (String(v).startsWith('c:') ? 'nieuwe maker (wacht ook op nakijken)' : String(v));
  return String(v);
}

export function StatusPill({ status }: { status: ContributionStatus }) {
  return status === 'approved' ? (
    <Pill tone="herb">Opgenomen</Pill>
  ) : status === 'rejected' ? (
    <Pill tone="line">Niet opgenomen</Pill>
  ) : (
    <Pill>Wacht op nakijken</Pill>
  );
}
