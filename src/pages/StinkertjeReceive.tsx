import { Heart } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { create, db } from '../db/db';
import { decodeStinkertje } from '../lib/stinkertje';
import { milkLabel, rindLabel, styleLabel } from '../lib/labels';
import { t } from '../i18n';
import { Button } from '../ui/controls';
import { Card, EmptyState, Page, Pill } from '../ui/layout';
import { useRequireMember } from '../ui/member';
import { Stars } from '../ui/Stars';

export default function StinkertjeReceive() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const s = decodeStinkertje(params.get('d') ?? '');
  const [saved, setSaved] = useState(false);
  const requireMember = useRequireMember();

  if (!s)
    return (
      <Page title={t('Stinkertje')}>
        <EmptyState icon={<Heart size={34} />} title={t('Deze link werkt niet')} />
      </Page>
    );

  async function keep() {
    if (!requireMember(t('Log in voor je verlanglijst.'))) return;
    await create(db.wishlist, { name: s!.name, maker: s!.maker, tippedBy: s!.from, note: s!.note, rating: s!.rating });
    setSaved(true);
  }

  const origin = [s.region, s.country && t(s.country)].filter(Boolean).join(', ');
  return (
    <Page
      title={t('Stinkertje')}
      footer={
        saved ? (
          <Button className="flex-1" onClick={() => navigate('/plank?tab=verlanglijst', { replace: true })}>
            {t('Naar je verlanglijst')}
          </Button>
        ) : (
          <Button className="flex-1" onClick={keep}>
            <Heart size={20} /> {t('Op mijn verlanglijst')}
          </Button>
        )
      }
    >
      <p className="mt-2 text-center text-muted">{s.from ? t('{naam} stuurt je een stinkertje', { naam: s.from }) : t('Je hebt een stinkertje gekregen')}</p>
      <Card className="mt-4 p-6 text-center">
        <div className="mx-auto mb-4 grid h-20 w-20 place-items-center rounded-full bg-curd font-serif text-4xl text-crust/60">{s.name.charAt(0).toUpperCase()}</div>
        <h2 className="font-serif text-[28px] leading-tight text-crust">{s.name}</h2>
        {s.maker && <p className="mt-1 text-crust">{s.maker}</p>}
        {origin && <p className="text-muted">{origin}</p>}
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {s.style && <Pill>{styleLabel(s.style)}</Pill>}
          {s.rind && s.rind !== 'geen' && <Pill>{rindLabel(s.rind)}</Pill>}
          {s.milkAnimal && <Pill>{milkLabel(s.milkAnimal)}</Pill>}
          {s.pdo && <Pill tone="wax">{t('AOP')}</Pill>}
        </div>
        {s.rating && (
          <div className="mt-4 flex justify-center">
            <Stars value={s.rating} size={24} showNumber />
          </div>
        )}
        {s.note && <p className="mt-4 font-serif text-lg italic text-crust">“{s.note}”</p>}
      </Card>
      {saved && <p className="mt-4 text-center text-herb">{t('Staat op je verlanglijst.')}</p>}
    </Page>
  );
}
