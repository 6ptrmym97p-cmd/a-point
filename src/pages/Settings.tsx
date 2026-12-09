import { ChevronRight, Info, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { VERSION } from '../lib/version';
import { useAccount } from '../lib/social';
import { Avatar } from '../ui/Social';
import { Page, Section } from '../ui/layout';

/** Instellingen: je account en over de app. Je kaasplank bewaar je door in te loggen. */
export default function Settings() {
  return (
    <Page back title="Instellingen">
      <AccountLink />

      <Section title="Over">
        <Link to="/over" className="flex items-center gap-3 rounded-card bg-paper p-4 transition hover:bg-[#ece7de]">
          <Info className="shrink-0 text-crust" />
          <div className="flex-1">
            <div className="font-medium text-crust">Over à point</div>
            <div className="text-sm text-muted">Versie {VERSION} · wat is nieuw, bronnen en privacy</div>
          </div>
          <ChevronRight size={20} className="shrink-0 text-muted" />
        </Link>
      </Section>
    </Page>
  );
}

/** Inloggen voor recensies, volgen en je kaasplank op al je apparaten; alleen als delen aanstaat. */
function AccountLink() {
  const account = useAccount();
  if (account.status === 'uit') return null;
  const member = account.status === 'lid' ? account.profile : undefined;
  return (
    <Section title="Account">
      <Link to="/account" className="flex items-center gap-3 rounded-card bg-paper p-4 transition hover:bg-[#ece7de]">
        {member ? <Avatar name={member.name} /> : <UserRound className="shrink-0 text-crust" />}
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium text-crust">{member ? member.name : account.status === 'naam-kiezen' ? 'Kies een naam' : 'Inloggen met Google'}</div>
          <div className="text-sm text-muted">{member ? 'Je profiel, zichtbaarheid en uitloggen' : 'Bewaar je kaasplank, deel recensies en volg proevers'}</div>
        </div>
        <ChevronRight size={20} className="shrink-0 text-muted" />
      </Link>
    </Section>
  );
}
