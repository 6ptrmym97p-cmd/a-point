import { Send, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Cheese } from '../db/types';
import { useAccount } from '../lib/social';
import { stinkertjeFrom, stinkertjeUrl } from '../lib/stinkertje';
import { Avatar } from './Social';
import { Button, Field, IconButton, Textarea } from './controls';

/** Onderblad om een stinkertje te sturen via het deelmenu van de telefoon. */
export function StinkertjeSheet({ cheese, rating, onClose }: { cheese: Cheese; rating?: number; onClose: () => void }) {
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  // Een stinkertje komt van je gebruikersnaam; zonder account van "Iemand".
  const account = useAccount();
  const from = account.status === 'lid' ? account.profile.name : '';

  async function send() {
    const url = stinkertjeUrl(stinkertjeFrom(cheese, rating, note, from));
    const text = `${from.trim() || 'Iemand'} stuurt je een stinkertje: ${cheese.name}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Een stinkertje', text, url });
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
          <h2 className="font-serif text-2xl text-crust">Stuur een stinkertje</h2>
          <IconButton label="Sluiten" onClick={onClose}>
            <X size={24} />
          </IconButton>
        </div>
        <div className="space-y-4 px-4 pt-2 pb-4">
          <p className="text-muted">
            Je tipt <span className="font-medium text-crust">{cheese.name}</span>
            {rating ? ' met jouw score' : ''}. De ontvanger kan hem op de eigen verlanglijst zetten.
          </p>
          <Field label="Waarom deze proeven?">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="bv. Neem hem mee naar het weekend, met een glas Vin Jaune" maxLength={300} />
          </Field>
          <div>
            <div className="text-[15px] font-medium text-crust">Van</div>
            {from ? (
              <div className="mt-1.5 flex items-center gap-2.5 text-[16px] text-crust">
                <Avatar name={from} /> {from}
              </div>
            ) : (
              <p className="mt-1 text-[15px] text-muted">
                Iemand.{' '}
                {account.status !== 'uit' && (
                  <Link to="/profiel" className="font-medium text-crust underline underline-offset-4">
                    Log in, dan staat je naam erbij.
                  </Link>
                )}
              </p>
            )}
          </div>
          <Button className="w-full" onClick={send}>
            <Send size={20} /> {copied ? 'Link gekopieerd' : 'Versturen'}
          </Button>
          {copied && <p className="text-center text-sm text-muted">Plak de link in een bericht.</p>}
        </div>
      </div>
    </div>
  );
}
