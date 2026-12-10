import { Bell, ChartColumn, ChevronRight, Info, Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useBoard } from '../db/queries';
import { t } from '../i18n';
import { cheeseCount, formatRating } from '../lib/format';
import { refreshProfile, signOut, useAccount } from '../lib/social';
import { useUnread } from '../lib/unread';
import { VERSION } from '../lib/version';
import { Button, IconButton } from '../ui/controls';
import { LanguagePicker } from '../ui/LanguageSwitch';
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
  const unread = useUnread();
  return (
    <Page
      title={t('Profiel')}
      actions={
        member && (
          <>
            <IconButton label={unread ? t('Meldingen ({n} nieuw)', { n: unread }) : t('Meldingen')} onClick={() => navigate('/meldingen')}>
              <span className="relative">
                <Bell size={22} />
                {unread > 0 && <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-wax ring-2 ring-white" />}
              </span>
            </IconButton>
            <IconButton label={t('Account en privacy')} onClick={() => navigate('/account')}>
              <Settings size={22} />
            </IconButton>
          </>
        )
      }
    >
      {account.status === 'gast' && <SignIn error={account.error} />}
      {account.status === 'bezig' && <p className="mt-6 text-center text-muted">{t('Bezig met inloggen…')}</p>}
      {account.status === 'fout' && (
        <div className="mt-6 space-y-4">
          <p className="text-[15px] font-medium text-wax">{account.error}</p>
          <div className="flex gap-2">
            <Button variant="secondary" size="md" onClick={() => refreshProfile()}>
              {t('Opnieuw')}
            </Button>
            <Button variant="ghost" size="md" onClick={() => signOut()}>
              {t('Uitloggen')}
            </Button>
          </div>
        </div>
      )}
      {account.status === 'naam-kiezen' && <ChooseName email={account.email} />}
      {member && <ReviewerView id={member.userId} own />}

      <Section title={t('Jij en kaas')}>
        <div className="space-y-2">
          {!needsLogin && <TasteLink />}
          {member && <RowLink to="/account" icon={<Settings className="text-crust" />} title={t('Account en privacy')} />}
          <RowLink to="/over" icon={<Info className="text-crust" />} title={t('Over à point')}>
            {t('Versie {v}', { v: VERSION })}
          </RowLink>
        </div>
      </Section>
      <Section title={t('Taal')}>
        <LanguagePicker />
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
    <RowLink to="/statistiek" icon={<ChartColumn className="text-crust" />} title={t('Jouw smaak')}>
      {tastings.length > 0 && `${cheeseCount(board!.summaries.filter((s) => s.tastings.length).length)} · ${t('gemiddeld {score}', { score: formatRating(avg!) })}`}
    </RowLink>
  );
}

function RowLink({ to, icon, title, children }: { to: string; icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-card bg-paper p-4 transition hover:bg-[#ece7de]">
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-crust">{title}</span>
        {children && <span className="block text-sm text-muted">{children}</span>}
      </span>
      <ChevronRight size={20} className="shrink-0 text-muted" />
    </Link>
  );
}
