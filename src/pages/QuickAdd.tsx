import { X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { create, db, save } from '../db/db';
import type { Cheese } from '../db/types';
import { addToUserCatalog, fromCatalog, type Suggestion } from '../lib/catalog';
import { today } from '../lib/format';
import { addPhoto, type Compressed, useObjectUrl } from '../lib/images';
import { AgeInput, type AgeValue } from '../ui/AgeInput';
import { Button, Field, IconButton, Input } from '../ui/controls';
import { Page, Section } from '../ui/layout';
import { NameAutocomplete } from '../ui/NameAutocomplete';
import { PhotoInput } from '../ui/PhotoInput';
import { ShopPicker, resolveShop } from '../ui/ShopPicker';

/** Snel toevoegen bij de kaasboer: alles op één scherm, Opslaan in de duimzone. */
export default function QuickAdd() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [name, setName] = useState(params.get('naam') ?? '');
  const [picked, setPicked] = useState<Suggestion>();
  const [maker, setMaker] = useState(params.get('maker') ?? '');
  const [shopId, setShopId] = useState<string>();
  const [newShop, setNewShop] = useState('');
  const [age, setAge] = useState<AgeValue>({});
  const [photo, setPhoto] = useState<Compressed>();
  const photoUrl = useObjectUrl(photo?.blob);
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

  async function findOrCreateCheese(): Promise<Cheese> {
    if (picked?.kind === 'cheese') {
      const c = picked.cheese;
      if (maker.trim() && maker.trim() !== c.maker) {
        const next = { ...c, maker: maker.trim() };
        await save(db.cheeses, next);
        return next;
      }
      return c;
    }
    const base = picked?.kind === 'catalog' ? fromCatalog(picked.entry) : {};
    let c = await create(db.cheeses, { ...base, name: name.trim(), maker: maker.trim() || undefined });
    if (!picked) {
      c = { ...c, catalogId: await addToUserCatalog(c) };
      await save(db.cheeses, c);
    }
    return c;
  }

  async function submit() {
    setBusy(true);
    try {
      const cheese = await findOrCreateCheese();
      await create(db.purchases, {
        cheeseId: cheese.id,
        date: today(),
        shopId: await resolveShop(shopId, newShop),
        statedAge: age.statedAge?.value ? age.statedAge : undefined,
        productionDate: age.productionDate,
      });
      if (photo) await addPhoto(cheese.id, 'kaas', photo);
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
      {picked?.kind === 'cheese' && <p className="mt-2 text-sm text-muted">Ligt al op je plank: dit wordt een nieuwe aankoop.</p>}

      <Section title="Foto">
        {photoUrl ? (
          <div className="relative">
            <img src={photoUrl} alt="" className="h-48 w-full rounded-card object-cover" />
            <IconButton label="Foto weghalen" className="absolute top-2 right-2 bg-paper/90" onClick={() => setPhoto(undefined)}>
              <X size={20} />
            </IconButton>
          </div>
        ) : (
          <PhotoInput onPhoto={setPhoto} />
        )}
      </Section>

      <Section title="Kaasboer">
        <ShopPicker value={shopId} onChange={setShopId} newName={newShop} onNewName={setNewShop} />
      </Section>

      <Section title="Leeftijd">
        <AgeInput value={age} onChange={setAge} />
      </Section>

      <Section>
        <Field label="Maker / boerderij (optioneel)">
          <Input value={maker} onChange={(e) => setMaker(e.target.value)} placeholder="bv. Fromagerie …" autoCapitalize="words" />
        </Field>
      </Section>
    </Page>
  );
}
