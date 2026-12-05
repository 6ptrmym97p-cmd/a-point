import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { create, db, deleteCheese, save } from '../db/db';
import type { Cheese } from '../db/types';
import { BUILT_IN, syncUserCatalog } from '../lib/catalog';
import { MILK_ANIMALS, MILK_TREATMENTS, milkLabel, STYLES, styleLabel } from '../lib/labels';
import { Button, Chip, ChipSelect, Field, Input, Textarea } from '../ui/controls';
import { Card, Page, Pill, Section } from '../ui/layout';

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

  // Een kaas uit de kaasdatabase: wat de database weet staat vast; alleen lege velden en je eigen gegevens zijn vrij.
  const entry = draft.catalogId ? BUILT_IN.find((e) => e.id === draft.catalogId) : undefined;
  const fixed = (k: 'name' | 'country' | 'region' | 'style' | 'milkAnimal' | 'pdo' | 'isGouda') => entry?.[k] !== undefined;

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const text = (k: 'name' | 'maker' | 'affineur' | 'country' | 'region' | 'notes') => ({
    value: draft[k] ?? '',
    onChange: (e: { target: { value: string } }) => set(k, e.target.value || undefined),
  });

  async function submit() {
    const clean = { ...draft, name: draft.name.trim() };
    // Vaste velden altijd terugzetten naar de database, ook als ze ooit anders waren opgeslagen.
    if (entry) for (const k of ['name', 'country', 'region', 'style', 'milkAnimal', 'pdo', 'isGouda'] as const) if (entry[k] !== undefined) Object.assign(clean, { [k]: entry[k] });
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
      {entry && (
        <Card className="mb-5 p-4">
          <div className="font-serif text-[22px] text-crust">{entry.name}</div>
          <div className="mt-0.5 text-[15px] text-muted">{[entry.region, entry.country].filter(Boolean).join(', ')}</div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {entry.style && <Pill>{styleLabel(entry.style)}</Pill>}
            {entry.milkAnimal && <Pill>{milkLabel(entry.milkAnimal)}</Pill>}
            {entry.pdo && <Pill tone="wax">AOP</Pill>}
            {entry.isGouda && <Pill>Goudse kaas</Pill>}
          </div>
          <p className="mt-3 text-sm text-muted">
            Uit de kaasdatabase; deze gegevens liggen vast. Je vult hieronder je eigen gegevens in, en wat de database nog niet weet.
          </p>
        </Card>
      )}
      <div className="space-y-4">
        {!fixed('name') && (
          <Field label="Naam">
            <Input {...text('name')} placeholder="bv. Comté 24 maanden" autoCapitalize="words" />
          </Field>
        )}
        <Field label="Maker / boerderij">
          <Input {...text('maker')} placeholder="bv. Fruitière de …" />
        </Field>
        <Field label="Affineur">
          <Input {...text('affineur')} placeholder="bv. Marcel Petite" />
        </Field>
        {!(fixed('country') && fixed('region')) && (
          <div className="grid grid-cols-2 gap-3">
            {!fixed('country') && (
              <Field label="Land">
                <Input {...text('country')} placeholder="Frankrijk" />
              </Field>
            )}
            {!fixed('region') && (
              <Field label="Regio">
                <Input {...text('region')} placeholder="Jura" />
              </Field>
            )}
          </div>
        )}
      </div>

      {!fixed('style') && (
        <Section title="Stijl">
          <ChipSelect options={STYLES} value={draft.style} onChange={(v) => set('style', v)} />
        </Section>
      )}
      <Section title="Melk">
        <div className="space-y-3">
          {!fixed('milkAnimal') && <ChipSelect options={MILK_ANIMALS} value={draft.milkAnimal} onChange={(v) => set('milkAnimal', v)} />}
          <ChipSelect options={MILK_TREATMENTS} value={draft.milkTreatment} onChange={(v) => set('milkTreatment', v)} />
        </div>
      </Section>
      {!(fixed('pdo') && fixed('isGouda')) && (
      <Section title="Kenmerken">
        <div className="flex flex-wrap gap-2">
          {!fixed('pdo') && (
            <Chip selected={!!draft.pdo} onClick={() => set('pdo', !draft.pdo || undefined)}>
              AOP / BOB
            </Chip>
          )}
          {!fixed('isGouda') && (
            <Chip selected={!!draft.isGouda} onClick={() => set('isGouda', !draft.isGouda || undefined)}>
              Goudse / boerenkaas
            </Chip>
          )}
        </div>
        <p className="mt-2 text-sm text-muted">Bij Goudse kaas en boerenkaas toon ik de rijpingsklasse (jong, belegen, oud…).</p>
      </Section>
      )}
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
