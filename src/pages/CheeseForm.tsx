import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { create, db, save } from '../db/db';
import { removeCheese } from '../db/remove';
import type { Cheese } from '../db/types';
import { BUILT_IN, syncUserCatalog } from '../lib/catalog';
import { canonicalId } from '../lib/catalogOverlay';
import { findMaker } from '../lib/makers';
import { t } from '../i18n';
import { MILK_ANIMALS, MILK_TREATMENTS, milkLabel, RINDS, rindLabel, STYLES, styleLabel } from '../lib/labels';
import { Button, Chip, ChipSelect, Field, Input, Textarea } from '../ui/controls';
import { Card, Page, Pill, Section } from '../ui/layout';
import { MakerPicker } from '../ui/MakerPicker';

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
  const entry = draft.catalogId ? BUILT_IN.find((e) => e.id === canonicalId(draft.catalogId!)) : undefined;
  const fixed = (k: 'name' | 'country' | 'region' | 'style' | 'rind' | 'milkAnimal' | 'pdo' | 'isGouda') => entry?.[k] !== undefined;

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const text = (k: 'name' | 'country' | 'region' | 'notes') => ({
    value: draft[k] ?? '',
    onChange: (e: { target: { value: string } }) => set(k, e.target.value || undefined),
  });

  async function submit() {
    // Alleen makers en affineurs uit de lijst tellen: een nieuwe stel je voor aan de beheerder. Een oude, zelf
    // ingevulde naam blijft staan zolang je hem niet verandert. De vaste makerkoppeling volgt het huis.
    const house = (k: 'maker' | 'affineur') => {
      const v = draft[k]?.trim();
      if (!v) return undefined;
      return findMaker(v)?.name ?? (v === original?.[k]?.trim() ? v : undefined);
    };
    const maker = house('maker');
    const affineur = house('affineur');
    const clean = { ...draft, name: draft.name.trim(), maker, affineur, makerId: findMaker(maker)?.id ?? findMaker(affineur)?.id };
    // Vaste velden altijd terugzetten naar de database, ook als ze ooit anders waren opgeslagen.
    if (entry) for (const k of ['name', 'country', 'region', 'style', 'rind', 'milkAnimal', 'pdo', 'isGouda'] as const) if (entry[k] !== undefined) Object.assign(clean, { [k]: entry[k] });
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
    if (original && (await removeCheese(original))) navigate('/plank', { replace: true });
  }

  return (
    <Page
      back
      title={original ? t('Kaas bewerken') : t('Nieuwe kaas')}
      footer={
        <Button className="flex-1" disabled={!draft.name?.trim()} onClick={submit}>
          {t('Opslaan')}
        </Button>
      }
    >
      {entry && (
        <Card className="mb-5 p-4">
          <div className="font-serif text-[22px] text-crust">{entry.name}</div>
          <div className="mt-0.5 text-[15px] text-muted">{[entry.region, entry.country && t(entry.country)].filter(Boolean).join(', ')}</div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {entry.style && <Pill>{styleLabel(entry.style)}</Pill>}
            {entry.rind && entry.rind !== 'geen' && <Pill>{rindLabel(entry.rind)}</Pill>}
            {entry.milkAnimal && <Pill>{milkLabel(entry.milkAnimal)}</Pill>}
            {entry.pdo && <Pill tone="wax">{t('AOP')}</Pill>}
            {entry.isGouda && <Pill>{t('Goudse kaas')}</Pill>}
          </div>
        </Card>
      )}
      <div className="space-y-4">
        {!fixed('name') && (
          <Field label={t('Naam')}>
            <Input {...text('name')} placeholder={t('bv. Comté 24 maanden')} autoCapitalize="words" />
          </Field>
        )}
        <MakerPicker label={t('Maker / boerderij')} value={draft.maker ?? ''} onChange={(v) => set('maker', v || undefined)} legacy={original?.maker} placeholder={t('Zoek in de lijst')} />
        <MakerPicker label={t('Affineur')} value={draft.affineur ?? ''} onChange={(v) => set('affineur', v || undefined)} legacy={original?.affineur} placeholder={t('bv. Marcel Petite')} />
        {!(fixed('country') && fixed('region')) && (
          <div className="grid grid-cols-2 gap-3">
            {!fixed('country') && (
              <Field label={t('Land')}>
                <Input {...text('country')} placeholder={t('Frankrijk')} />
              </Field>
            )}
            {!fixed('region') && (
              <Field label={t('Regio')}>
                <Input {...text('region')} placeholder={t('Jura')} />
              </Field>
            )}
          </div>
        )}
      </div>

      {!(fixed('style') && fixed('rind')) && (
        <Section title={fixed('style') ? t('Korst') : fixed('rind') ? t('Soort') : t('Soort en korst')}>
          <div className="space-y-3">
            {!fixed('style') && <ChipSelect options={STYLES} value={draft.style} onChange={(v) => set('style', v)} />}
            {!fixed('rind') && <ChipSelect options={RINDS} value={draft.rind} onChange={(v) => set('rind', v)} />}
          </div>
        </Section>
      )}
      <Section title={t('Melk')}>
        <div className="space-y-3">
          {!fixed('milkAnimal') && <ChipSelect options={MILK_ANIMALS} value={draft.milkAnimal} onChange={(v) => set('milkAnimal', v)} />}
          <ChipSelect options={MILK_TREATMENTS} value={draft.milkTreatment} onChange={(v) => set('milkTreatment', v)} />
        </div>
      </Section>
      {!(fixed('pdo') && fixed('isGouda')) && (
      <Section title={t('Kenmerken')}>
        <div className="flex flex-wrap gap-2">
          {!fixed('pdo') && (
            <Chip selected={!!draft.pdo} onClick={() => set('pdo', !draft.pdo || undefined)}>
              {t('AOP / BOB')}
            </Chip>
          )}
          {!fixed('isGouda') && (
            <Chip selected={!!draft.isGouda} onClick={() => set('isGouda', !draft.isGouda || undefined)}>
              {t('Goudse / boerenkaas')}
            </Chip>
          )}
        </div>
      </Section>
      )}
      <Section title={t('Notitie')}>
        <Textarea {...text('notes')} placeholder={t('Wat wil je onthouden?')} />
      </Section>

      {original && (
        <Section>
          <Button variant="danger" size="md" className="w-full" onClick={remove}>
            {t('Van je plank halen')}
          </Button>
        </Section>
      )}
    </Page>
  );
}
