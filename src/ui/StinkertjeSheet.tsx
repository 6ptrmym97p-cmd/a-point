import { Send, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Cheese } from '../db/types';
import { useGrapje } from '../lib/grapje';
import { useAccount } from '../lib/social';
import { stinkertjeFrom, stinkertjeUrl } from '../lib/stinkertje';
import { t } from '../i18n';
import { Avatar } from './Social';
import { Button, Field, IconButton, Textarea } from './controls';

/** Onderblad om een stinkertje te sturen via het deelmenu van de telefoon. */
export function StinkertjeSheet({ cheese, rating, onClose }: { cheese: Cheese; rating?: number; onClose: () => void }) {
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  const grap = useGrapje('stinkertje');
  // Een stinkertje komt van je gebruikersnaam; zonder account van "Iemand".
  const account = useAccount();
  const from = account.status === 'lid' ? account.profile.name : '';

  async function send() {
    const url = stinkertjeUrl(stinkertjeFrom(cheese, rating, note, from));
    const text = t('{naam} stuurt je een stinkertje: {kaas}', { naam: from.trim() || t('Iemand'), kaas: cheese.name });
    if (navigator.share) {
      try {
        await navigator.share({ title: t('Een stinkertje'), text, url });
        onClose();
        return;
      } catch (e) {
        if ((e as DOMException).name === 'AbortError') return;
      }
    }
    await navigator.clipboard.writeText(`${text}\n${url}`);
    setCopied(true);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-ink/40 lg:items-center lg:p-8" onClick={onClose}>
      <div className="pb-safe mx-auto w-full max-w-xl rounded-t-[1.75rem] bg-cream lg:rounded-[1.75rem]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 pt-4">
          <h2 className="font-serif text-2xl text-crust">{t('Stuur een stinkertje')}</h2>
          <IconButton label={t('Sluiten')} onClick={onClose}>
            <X size={24} />
          </IconButton>
        </div>
        <div className="space-y-4 px-4 pt-2 pb-4">
          {grap && <p className="text-[15px] text-muted">{grap}</p>}
          <Field label={t('Waarom deze proeven?')}>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('bv. Lekker met een glas Vin Jaune')} maxLength={300} />
          </Field>
          <div>
            <div className="text-[15px] font-medium text-crust">{t('Van')}</div>
            {from ? (
              <div className="mt-1.5 flex items-center gap-2.5 text-[16px] text-crust">
                <Avatar name={from} /> {from}
              </div>
            ) : (
              <p className="mt-1 text-[15px] text-muted">
                {t('Iemand')}
                {account.status !== 'uit' && (
                  <>
                    {' · '}
                    <Link to="/profiel" className="font-medium text-crust underline underline-offset-4">
                      {t('Inloggen')}
                    </Link>
                  </>
                )}
              </p>
            )}
          </div>
          <Button className="w-full" onClick={send}>
            <Send size={20} /> {copied ? t('Link gekopieerd') : t('Versturen')}
          </Button>
        </div>
      </div>
    </div>
  );
}
