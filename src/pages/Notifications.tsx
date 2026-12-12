import { Bell, Wind } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../i18n';
import { timeAgo } from '../lib/format';
import { useGrapje } from '../lib/grapje';
import { useAccount } from '../lib/social';
import { markInboxSeen, refreshInbox, useInbox } from '../lib/social/inbox';
import { EmptyState, Page } from '../ui/layout';
import { Avatar } from '../ui/Social';

/** Meldingen: wie er bij jouw recensies "Zo, dat ziet er stinkerig uit zeg!" riep. */
export default function Notifications() {
  const account = useAccount();
  const { items, seen } = useInbox();
  // Wat nieuw was toen je hier kwam, blijft gemarkeerd zolang je kijkt.
  const [seenBefore] = useState(seen);
  const stil = useGrapje('geenMeldingen');
  useEffect(() => {
    refreshInbox().then(markInboxSeen);
  }, []);
  useEffect(() => markInboxSeen(), [items]);

  return (
    <Page back title={t('Meldingen')}>
      {account.status !== 'lid' ? (
        <EmptyState icon={<Bell />} title={t('Meldingen')} text={t('Log in om meldingen te krijgen.')} />
      ) : items.length === 0 ? (
        <EmptyState icon={<Bell />} title={t('Nog geen meldingen')} text={t('Vindt iemand je recensie stinkerig, dan zie je dat hier.')} grap={stil} />
      ) : (
        <ul className="divide-y divide-line">
          {items.map((n) => (
            <li key={`${n.reviewId}:${n.userId}`} className={`flex gap-3 px-1 py-3.5 ${n.at > seenBefore ? 'bg-curd-soft/50' : ''}`}>
              <Link to={`/proever/${n.userId}`} className="shrink-0">
                <Avatar name={n.name} />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] text-crust">
                  <Link to={`/proever/${n.userId}`} className="font-semibold">
                    {n.name}
                  </Link>
                  : “{t('Zo, dat ziet er stinkerig uit zeg!')}”
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted">
                  <Wind size={13} aria-hidden />
                  <Link to={`/catalogus/${encodeURIComponent(n.cheeseKey)}`} className="truncate underline decoration-line underline-offset-2">
                    {n.cheese}
                  </Link>
                  <span className="shrink-0">· {timeAgo(n.at)}</span>
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
