import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { create, db, save } from '../db/db';
import type { Cheese } from '../db/types';
import { addToUserCatalog, fromCatalog, type Suggestion } from '../lib/catalog';
import { Button, Field, Input } from '../ui/controls';
import { Page, Section } from '../ui/layout';
import { NameAutocomplete } from '../ui/NameAutocomplete';

/** Snel toevoegen bij de kaasboer: alles op één scherm, Opslaan in de duimzone. */
export default function QuickAdd() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [name, setName] = useState(params.get('naam') ?? '');
  const [picked, setPicked] = useState<Suggestion>();
  const [maker, setMaker] = useState('');
  const [busy, setBusy] = useState(false);

  function pick(s: Suggestion) {
    setPicked(s);
    if (s.kind === 'cheese') {
      setName(s.cheese.name);
      setMaker(s.cheese.maker ?? '');
    } else {
      setName(s.entry.name);
    }
  }

  function changeName(v: string) {
    setName(v);
    setPicked(undefined);
  }

  async function submit() {
    setBusy(true);
    try {
      let cheese: Cheese;
      if (picked?.kind === 'cheese') {
        cheese = picked.cheese;
        if (maker.trim() && maker.trim() !== cheese.maker) {
          cheese = { ...cheese, maker: maker.trim() };
          await save(db.cheeses, cheese);
        }
      } else {
        const base = picked?.kind === 'catalog' ? fromCatalog(picked.entry) : {};
        cheese = await create(db.cheeses, { ...base, name: name.trim(), maker: maker.trim() || undefined });
        if (!picked) {
          cheese = { ...cheese, catalogId: await addToUserCatalog(cheese) };
          await save(db.cheeses, cheese);
        }
      }
      navigate(`/kaas/${cheese.id}`, { replace: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page
      back
      title="Kaas toevoegen"
      footer={
        <Button className="flex-1" disabled={!name.trim() || busy} onClick={submit}>
          Opslaan
        </Button>
      }
    >
      <NameAutocomplete value={name} onChange={changeName} onPick={pick} picked={!!picked} />
      {name.trim() && !picked && <p className="mt-2 text-sm text-muted">Nieuwe kaas: hij komt ook in je eigen catalogus.</p>}

      <Section>
        <Field label="Maker / boerderij (optioneel)">
          <Input value={maker} onChange={(e) => setMaker(e.target.value)} placeholder="bv. Fromagerie …" autoCapitalize="words" />
        </Field>
      </Section>
    </Page>
  );
}
