import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Heart, Plus, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { alive, create, db, save, softDelete } from '../db/db';
import type { WishItem } from '../db/types';
import type { Suggestion } from '../lib/catalog';
import { useGrapje } from '../lib/grapje';
import { t, tn } from '../i18n';
import { Button, Field, IconButton, Input, Textarea } from '../ui/controls';
import { KaasstressCard } from '../ui/KaasstressCard';
import { Card, EmptyState, Section } from '../ui/layout';
import { NameAutocomplete } from '../ui/NameAutocomplete';
import { Stars } from '../ui/Stars';
import { ask } from '../ui/ask';

/** Oude links naar de verlanglijst: die staat nu als tab onder Mijn kazen. */
export default function Wishlist() {
  return <Navigate to="/plank?tab=verlanglijst" replace />;
}

/** De verlanglijst, als tab onder Mijn kazen: wat je nog wilt proeven, met Kaasstress als je niet kunt kiezen. */
export function WishlistTab() {
  const navigate = useNavigate();
  const items = useLiveQuery(async () => alive(await db.wishlist.toArray()).sort((a, b) => b.createdAt - a.createdAt), []);
  const [adding, setAdding] = useState(false);
  const leeg = useGrapje('legeVerlanglijst');
  if (!items) return null;
  const open = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done);

  async function addToBoard(item: WishItem) {
    await save(db.wishlist, { ...item, done: true });
    const q = new URLSearchParams({ naam: item.name, ...(item.maker ? { maker: item.maker } : {}), gekocht: '1' });
    navigate(`/nieuw?${q}`);
  }

  return (
    <>
      {/* Een lege lijst heeft zijn eigen knoppen; dan geen teller "0 kazen" en geen tweede knop. */}
      {items.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">{tn(open.length, '{n} kaas om te proberen', '{n} kazen om te proberen')}</p>
          {!adding && (
            <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
              <Plus size={16} /> {t('Kaas op je lijst')}
            </Button>
          )}
        </div>
      )}
      {adding && <AddWish onDone={() => setAdding(false)} />}

      {items.length === 0 && !adding ? (
        <EmptyState
          icon={<Heart size={34} />}
          title={t('Nog niets op je verlanglijst')}
          text={leeg}
          action={
            <div className="flex flex-col gap-3">
              <Button onClick={() => setAdding(true)}>{t('Kaas op je lijst')}</Button>
              <Button variant="secondary" onClick={() => navigate('/')}>
                {t('Ontdek kazen')}
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {open.map((i) => (
            <WishCard key={i.id} item={i}>
              <Button size="md" className="flex-1" onClick={() => addToBoard(i)}>
                <Check size={18} /> {t('Gekocht')}
              </Button>
              <IconButton label={t('Verwijderen')} onClick={async () => (await ask({ title: t('“{naam}” van je verlanglijst halen?', { naam: i.name }), ok: t('Verwijderen'), danger: true })) && softDelete(db.wishlist, i.id)}>
                <Trash2 size={20} />
              </IconButton>
            </WishCard>
          ))}
        </div>
      )}

      {/* Weet je niet wat je nog wilt proeven? Kaasstress helpt kiezen. */}
      <KaasstressCard className="mt-6 lg:max-w-xl" />

      {done.length > 0 && (
        <Section title={t('Al geprobeerd')}>
          <div className="grid gap-3 opacity-70 lg:grid-cols-2">
            {done.map((i) => (
              <WishCard key={i.id} item={i}>
                <Button variant="ghost" size="sm" onClick={() => save(db.wishlist, { ...i, done: false })}>
                  <Undo2 size={16} /> {t('Terug op de lijst')}
                </Button>
              </WishCard>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}

function WishCard({ item, children }: { item: WishItem; children: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="font-serif text-lg text-crust">{item.name}</div>
      {item.maker && <div className="text-sm text-muted">{item.maker}</div>}
      {item.tippedBy && <div className="mt-1 text-sm text-rind">{t('Getipt door {naam}', { naam: item.tippedBy })}</div>}
      {item.rating && (
        <div className="mt-1">
          <Stars value={item.rating} size={14} showNumber />
        </div>
      )}
      {item.note && <p className="mt-2 text-[15px] italic text-crust">“{item.note}”</p>}
      <div className="mt-3 flex items-center gap-2">{children}</div>
    </Card>
  );
}

function AddWish({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<Suggestion>();
  const [maker, setMaker] = useState('');
  const [tippedBy, setTippedBy] = useState('');
  const [note, setNote] = useState('');

  function pick(s: Suggestion) {
    setPicked(s);
    setName(s.kind === 'cheese' ? s.cheese.name : s.entry.name);
    if (s.kind === 'cheese' && s.cheese.maker) setMaker(s.cheese.maker);
  }

  async function submit() {
    await create(db.wishlist, {
      name: name.trim(),
      catalogId: picked?.kind === 'catalog' ? picked.entry.id : undefined,
      maker: maker.trim() || undefined,
      tippedBy: tippedBy.trim() || undefined,
      note: note.trim() || undefined,
    });
    onDone();
  }

  return (
    <Card className="mb-5 space-y-4 p-4">
      <NameAutocomplete value={name} onChange={(v) => (setName(v), setPicked(undefined))} onPick={pick} picked={!!picked} placeholder={t('Welke kaas wil je proberen?')} />
      <Field label={t('Maker (optioneel)')}>
        <Input value={maker} onChange={(e) => setMaker(e.target.value)} autoCapitalize="words" />
      </Field>
      <Field label={t('Getipt door')}>
        <Input value={tippedBy} onChange={(e) => setTippedBy(e.target.value)} placeholder={t('bv. Marieke')} autoCapitalize="words" />
      </Field>
      <Field label={t('Notitie')}>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Waar te koop, waarom…')} />
      </Field>
      <div className="flex gap-3">
        <Button variant="secondary" size="md" className="flex-1" onClick={onDone}>
          {t('Annuleer')}
        </Button>
        <Button size="md" className="flex-1" disabled={!name.trim()} onClick={submit}>
          {t('Op de lijst')}
        </Button>
      </div>
    </Card>
  );
}
