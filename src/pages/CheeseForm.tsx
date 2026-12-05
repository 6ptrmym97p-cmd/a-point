import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { create, db, deleteCheese, save } from '../db/db';
import type { Cheese } from '../db/types';
import { syncUserCatalog } from '../lib/catalog';
import { MILK_ANIMALS, MILK_TREATMENTS, STYLES } from '../lib/labels';
import { Button, Chip, ChipSelect, Field, Input, Textarea } from '../ui/controls';
import { Page, Section } from '../ui/layout';

type Draft = Omit<Cheese, 'id' | 'createdAt' | 'updatedAt'>;

export default function CheeseForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>({ name: '' });
  const [original, setOriginal] = useState<Cheese>();

  useEffect(() => {
    if (!id) return;
    db.cheeses.get(id).then((c) => {
      if (!c) return;
      setOriginal(c);
      setDraft(c);
    });
  }, [id]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const text = (k: 'name' | 'maker' | 'affineur' | 'country' | 'region' | 'notes') => ({
    value: draft[k] ?? '',
    onChange: (e: { target: { value: string } }) => set(k, e.target.value || undefined),
  });

  async function submit() {
    const clean = { ...draft, name: draft.name.trim() };
    if (original) {
      const next = { ...original, ...clean } as Cheese;
      await save(db.cheeses, next);
      await syncUserCatalog(next);
      navigate(-1);
    } else {
      const c = await create(db.cheeses, clean);
      navigate(`/kaas/${c.id}`, { replace: true });
    }
  }

  async function remove() {
    if (!original || !confirm(`"${original.name}" en alle proefmomenten verwijderen?`)) return;
    await deleteCheese(original.id);
    navigate('/', { replace: true });
  }

  return (
    <Page
      back
      title={original ? 'Kaas bewerken' : 'Nieuwe kaas'}
      footer={
        <Button className="flex-1" disabled={!draft.name?.trim()} onClick={submit}>
          Opslaan
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label="Naam">
          <Input {...text('name')} placeholder="bv. Comté 24 maanden" autoCapitalize="words" />
        </Field>
        <Field label="Maker / boerderij">
          <Input {...text('maker')} placeholder="bv. Fruitière de …" />
        </Field>
        <Field label="Affineur">
          <Input {...text('affineur')} placeholder="bv. Marcel Petite" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Land">
            <Input {...text('country')} placeholder="Frankrijk" />
          </Field>
          <Field label="Regio">
            <Input {...text('region')} placeholder="Jura" />
          </Field>
        </div>
      </div>

      <Section title="Stijl">
        <ChipSelect options={STYLES} value={draft.style} onChange={(v) => set('style', v)} />
      </Section>
      <Section title="Melk">
        <div className="space-y-3">
          <ChipSelect options={MILK_ANIMALS} value={draft.milkAnimal} onChange={(v) => set('milkAnimal', v)} />
          <ChipSelect options={MILK_TREATMENTS} value={draft.milkTreatment} onChange={(v) => set('milkTreatment', v)} />
        </div>
      </Section>
      <Section title="Kenmerken">
        <div className="flex flex-wrap gap-2">
          <Chip selected={!!draft.pdo} onClick={() => set('pdo', !draft.pdo || undefined)}>
            AOP / BOB
          </Chip>
          <Chip selected={!!draft.isGouda} onClick={() => set('isGouda', !draft.isGouda || undefined)}>
            Goudse / boerenkaas
          </Chip>
        </div>
        <p className="mt-2 text-sm text-muted">Bij Goudse kaas en boerenkaas toon ik de rijpingsklasse (jong, belegen, oud…).</p>
      </Section>
      <Section title="Notitie">
        <Textarea {...text('notes')} placeholder="Wat wil je onthouden over deze kaas?" />
      </Section>

      {original && (
        <Section>
          <Button variant="danger" size="md" className="w-full" onClick={remove}>
            Kaas verwijderen
          </Button>
        </Section>
      )}
    </Page>
  );
}
