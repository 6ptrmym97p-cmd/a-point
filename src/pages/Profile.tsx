import { ChartColumn, ChevronRight, Info, Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useBoard } from '../db/queries';
import { formatRating } from '../lib/format';
import { refreshProfile, signOut, useAccount } from '../lib/social';
import { VERSION } from '../lib/version';
import { Button, IconButton } from '../ui/controls';
import { Page, Section } from '../ui/layout';
import { useMember } from '../ui/member';
import { ChooseName, Proposals, SignIn } from './Account';
import { ReviewerView } from './Reviewer';

/** Profiel: wie je bent als proever, je smaak, en de weg naar je account en over de app. */
export default function Profile() {
  const account = useAccount();
  const navigate = useNavigate();
  const member = account.status === 'lid' ? account.profile : undefined;
  const { needsLogin } = useMember();
  return (
    <Page
      title="Profiel"
      actions={
        member && (
          <IconButton label="Account en privacy" onClick={() => navigate('/account')}>
            <Settings size={22} />
          </IconButton>
        )
      }
    >
      {account.status === 'gast' && <SignIn error={account.error} />}
      {account.status === 'bezig' && <p className="mt-6 text-center text-muted">Bezig met inloggen…</p>}
      {account.status === 'fout' && (
        <div className="mt-6 space-y-4">
          <p className="text-[15px] font-medium text-wax">{account.error}</p>
          <div className="flex gap-2">
            <Button variant="secondary" size="md" onClick={() => refreshProfile()}>
              Opnieuw
            </Button>
            <Button variant="ghost" size="md" onClick={() => signOut()}>
              Uitloggen
            </Button>
          </div>
        </div>
      )}
      {account.status === 'naam-kiezen' && <ChooseName email={account.email} />}
      {member && <ReviewerView id={member.userId} own />}

      <Section title="Jij en kaas">
        <div className="space-y-2">
          {!needsLogin && <TasteLink />}
          {member && (
            <RowLink to="/account" icon={<Settings className="text-crust" />} title="Account en privacy">
              Naam, zichtbaarheid, delen en uitloggen
            </RowLink>
          )}
          <RowLink to="/over" icon={<Info className="text-crust" />} title="Over à point">
            Versie {VERSION} · wat is nieuw, bronnen en privacy
          </RowLink>
        </div>
      </Section>
      {member && <Proposals />}
    </Page>
  );
}

/** Naar Jouw smaak, met het belangrijkste getal er al bij. */
function TasteLink() {
  const board = useBoard();
  const tastings = board?.summaries.flatMap((s) => s.tastings) ?? [];
  const avg = tastings.length ? tastings.reduce((n, t) => n + t.rating, 0) / tastings.length : undefined;
  return (
    <RowLink to="/statistiek" icon={<ChartColumn className="text-crust" />} title="Jouw smaak">
      {tastings.length
        ? `${board!.summaries.filter((s) => s.tastings.length).length} kazen geproefd · gemiddeld ${formatRating(avg!)} sterren`
        : 'Zie welke kazen, leeftijden en kaasboeren jij het lekkerst vindt'}
    </RowLink>
  );
}

function RowLink({ to, icon, title, children }: { to: string; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-card bg-paper p-4 transition hover:bg-[#ece7de]">
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-crust">{title}</span>
        <span className="block text-sm text-muted">{children}</span>
      </span>
      <ChevronRight size={20} className="shrink-0 text-muted" />
    </Link>
  );
}
