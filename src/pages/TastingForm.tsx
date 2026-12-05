import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { create, db, save, softDelete } from '../db/db';
import type { TasteProfile, Tasting } from '../db/types';
import { today } from '../lib/format';
import { PAIRINGS, PROFILE_AXES, TAG_GROUPS, TEXTURES } from '../lib/labels';
import { Button, ChipMulti, ChipSelect, Field, Input, ProfileSlider, Textarea } from '../ui/controls';
import { Page, Section } from '../ui/layout';
import { StarInput } from '../ui/Stars';

type Draft = Omit<Tasting, 'id' | 'createdAt' | 'updatedAt'>;

export default function TastingForm() {
  const { cheeseId, tastingId } = useParams();
  const navigate = useNavigate();
  const [original, setOriginal] = useState<Tasting>();
  const [draft, setDraft] = useState<Draft>({ cheeseId: cheeseId ?? '', date: today(), rating: 0, tags: [], pairing: [] });
  const [customTag, setCustomTag] = useState('');

  useEffect(() => {
    if (!tastingId) return;
    db.tastings.get(tastingId).then((t) => {
      if (!t) return;
      setOriginal(t);
      setDraft(t);
    });
  }, [tastingId]);

  const cheese = useLiveQuery(() => (draft.cheeseId ? db.cheeses.get(draft.cheeseId) : undefined), [draft.cheeseId]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const setProfile = (k: keyof TasteProfile, v?: number) => set('profile', { ...draft.profile, [k]: v });

  const allKnownTags = TAG_GROUPS.flatMap((g) => g.tags);
  const extraTags = draft.tags.filter((t) => !allKnownTags.includes(t));

  function addCustomTag() {
    const t = customTag.trim().toLowerCase();
    if (t && !draft.tags.includes(t)) set('tags', [...draft.tags, t]);
    setCustomTag('');
  }

  async function submit() {
    if (original) await save(db.tastings, { ...original, ...draft });
    else await create(db.tastings, draft);
    navigate(-1);
  }

  async function remove() {
    if (!original || !confirm('Dit proefmoment verwijderen?')) return;
    await softDelete(db.tastings, original.id);
    navigate(-1);
  }

  return (
    <Page
      back
      title={cheese?.name ?? 'Proefmoment'}
      footer={
        <Button className="flex-1" disabled={!draft.rating} onClick={submit}>
          {original ? 'Opslaan' : 'Proefmoment opslaan'}
        </Button>
      }
    >
      <div className="py-4">
        <StarInput value={draft.rating} onChange={(v) => set('rating', v)} />
      </div>

      <Field label="Gegeten op">
        <Input type="date" value={draft.date} onChange={(e) => set('date', e.target.value || today())} />
      </Field>

      <Section title="Smaakprofiel">
        <div className="space-y-3">
          {PROFILE_AXES.map((a) => (
            <ProfileSlider
              key={a.key}
              left={a.left}
              right={a.right}
              value={draft.profile?.[a.key]}
              onChange={(v) => setProfile(a.key, v)}
            />
          ))}
        </div>
      </Section>

      <Section title="Smaaknoten">
        <div className="space-y-4">
          {TAG_GROUPS.map((g) => (
            <div key={g.name}>
              <div className="mb-2 text-sm font-medium text-muted">{g.name}</div>
              <ChipMulti options={g.tags} value={draft.tags} onChange={(v) => set('tags', v)} />
            </div>
          ))}
          {extraTags.length > 0 && <ChipMulti options={extraTags} value={draft.tags} onChange={(v) => set('tags', v)} />}
          <div className="flex gap-2">
            <Input
              value={customTag}
              onChange={(e) => setCustomTag(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustomTag())}
              placeholder="Eigen smaaknoot"
            />
            <Button variant="secondary" size="md" className="h-12" onClick={addCustomTag}>
              Voeg toe
            </Button>
          </div>
        </div>
      </Section>

      <Section title="Textuur">
        <ChipSelect options={TEXTURES.map((t) => ({ value: t, label: t }))} value={draft.texture} onChange={(v) => set('texture', v)} />
      </Section>

      <Section title="Waarbij">
        <ChipMulti options={PAIRINGS} value={draft.pairing} onChange={(v) => set('pairing', v)} />
      </Section>

      <Section>
        <div className="space-y-4">
          <Field label="Met wie">
            <Input value={draft.company ?? ''} onChange={(e) => set('company', e.target.value || undefined)} placeholder="bv. Anna en Sem" />
          </Field>
          <Field label="Notities">
            <Textarea value={draft.notes ?? ''} onChange={(e) => set('notes', e.target.value || undefined)} placeholder="Hoe was hij?" />
          </Field>
        </div>
      </Section>

      {original && (
        <Section>
          <Button variant="danger" size="md" className="w-full" onClick={remove}>
            Proefmoment verwijderen
          </Button>
        </Section>
      )}
    </Page>
  );
}
