import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Heart, Plus, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { alive, create, db, save, softDelete } from '../db/db';
import type { WishItem } from '../db/types';
import type { Suggestion } from '../lib/catalog';
import { Button, Field, IconButton, Input, Textarea } from '../ui/controls';
import { KaasstressCard } from '../ui/KaasstressCard';
import { Card, EmptyState, Page, Section } from '../ui/layout';
import { NameAutocomplete } from '../ui/NameAutocomplete';
import { Stars } from '../ui/Stars';

export default function Wishlist() {
  const navigate = useNavigate();
  const items = useLiveQuery(async () => alive(await db.wishlist.toArray()).sort((a, b) => b.createdAt - a.createdAt), []);
  const [adding, setAdding] = useState(false);
  if (!items) return null;
  const open = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done);

  async function addToBoard(item: WishItem) {
    await save(db.wishlist, { ...item, done: true });
    const q = new URLSearchParams({ naam: item.name, ...(item.maker ? { maker: item.maker } : {}) });
    navigate(`/nieuw?${q}`);
  }

  return (
    <Page
      wide
      title="Verlanglijst"
      actions={
        <IconButton label="Toevoegen" onClick={() => setAdding(true)}>
          <Plus size={24} />
        </IconButton>
      }
    >
      {/* Weet je niet wat je nog wilt proeven? Kaasstress helpt kiezen. */}
      <KaasstressCard className="mb-5 lg:max-w-xl" />
      {adding && <AddWish onDone={() => setAdding(false)} />}

      {items.length === 0 && !adding ? (
        <EmptyState
          icon={<Heart size={34} />}
          title="Nog niets op je verlanglijst"
          text="Tipt iemand je een kaas, of krijg je een stinkertje? Zet hem hier, dan vergeet je hem niet."
          action={<Button onClick={() => setAdding(true)}>Kaas toevoegen</Button>}
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {open.map((i) => (
            <WishCard key={i.id} item={i}>
              <Button size="md" className="flex-1" onClick={() => addToBoard(i)}>
                <Check size={18} /> Gekocht
              </Button>
              <IconButton label="Verwijderen" onClick={() => confirm(`"${i.name}" van je verlanglijst halen?`) && softDelete(db.wishlist, i.id)}>
                <Trash2 size={20} />
              </IconButton>
            </WishCard>
          ))}
        </div>
      )}

      {done.length > 0 && (
        <Section title="Al geprobeerd">
          <div className="grid gap-3 opacity-70 lg:grid-cols-2">
            {done.map((i) => (
              <WishCard key={i.id} item={i}>
                <Button variant="ghost" size="sm" onClick={() => save(db.wishlist, { ...i, done: false })}>
                  <Undo2 size={16} /> Terug op de lijst
                </Button>
              </WishCard>
            ))}
          </div>
        </Section>
      )}
    </Page>
  );
}

function WishCard({ item, children }: { item: WishItem; children: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="font-serif text-lg text-crust">{item.name}</div>
      {item.maker && <div className="text-sm text-muted">{item.maker}</div>}
      {item.tippedBy && <div className="mt-1 text-sm text-rind">Getipt door {item.tippedBy}</div>}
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
      <NameAutocomplete value={name} onChange={(v) => (setName(v), setPicked(undefined))} onPick={pick} picked={!!picked} placeholder="Welke kaas wil je proberen?" />
      <Field label="Maker (optioneel)">
        <Input value={maker} onChange={(e) => setMaker(e.target.value)} autoCapitalize="words" />
      </Field>
      <Field label="Getipt door">
        <Input value={tippedBy} onChange={(e) => setTippedBy(e.target.value)} placeholder="bv. Marieke" autoCapitalize="words" />
      </Field>
      <Field label="Notitie">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Waar te koop, waarom proberen…" />
      </Field>
      <div className="flex gap-3">
        <Button variant="secondary" size="md" className="flex-1" onClick={onDone}>
          Annuleer
        </Button>
        <Button size="md" className="flex-1" disabled={!name.trim()} onClick={submit}>
          Op de lijst
        </Button>
      </div>
    </Card>
  );
}
