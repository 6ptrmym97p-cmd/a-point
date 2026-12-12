import { Bell, ChartColumn, Info, Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useBoard } from '../db/queries';
import { t } from '../i18n';
import { cheeseCount, formatRating } from '../lib/format';
import { refreshProfile, signOut, useAccount } from '../lib/social';
import { useUnread } from '../lib/unread';
import { VERSION } from '../lib/version';
import { Button, IconButton } from '../ui/controls';
import { LanguagePicker } from '../ui/LanguageSwitch';
import { List, ListRow, Page, Section } from '../ui/layout';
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
          <IconButton label={unread ? t('Meldingen ({n} nieuw)', { n: unread }) : t('Meldingen')} onClick={() => navigate('/meldingen')}>
            <span className="relative">
              <Bell size={22} />
              {unread > 0 && <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-wax ring-2 ring-white" />}
            </span>
          </IconButton>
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

      <Section>
        <List>
          {!needsLogin && <TasteLink />}
          {member && <ListRow to="/account" icon={<Settings />} title={t('Account en privacy')} />}
          <ListRow to="/over" icon={<Info />} title={t('Over à point')} detail={t('Versie {v}', { v: VERSION })} />
        </List>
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
    <ListRow
      to="/statistiek"
      icon={<ChartColumn />}
      title={t('Jouw smaak')}
      detail={tastings.length > 0 && `${cheeseCount(board!.summaries.filter((s) => s.tastings.length).length)} · ${t('gemiddeld {score}', { score: formatRating(avg!) })}`}
    />
  );
}
