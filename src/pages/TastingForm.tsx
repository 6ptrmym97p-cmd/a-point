import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { alive, create, db, save, softDelete } from '../db/db';
import type { TasteProfile, Tasting } from '../db/types';
import { ageOn } from '../lib/age';
import { formatDate, today } from '../lib/format';
import { AgeBadge } from '../ui/AgeBadge';
import { PAIRINGS, PROFILE_AXES, TAG_GROUPS, TEXTURES } from '../lib/labels';
import { Button, Chip, ChipMulti, ChipSelect, Field, Input, ProfileSlider, Textarea } from '../ui/controls';
import { Page, Section } from '../ui/layout';
import { StarInput } from '../ui/Stars';
import { setShareDefault, shareDefault, syncReviews, useAccount } from '../lib/social';
import { cheeseKeyOf } from '../lib/social/review';
import { ShareCard } from '../ui/Social';

type Draft = Omit<Tasting, 'id' | 'createdAt' | 'updatedAt'>;

export default function TastingForm() {
  const { cheeseId, tastingId } = useParams();
  const navigate = useNavigate();
  const fresh = !!(useLocation().state as { nieuw?: boolean } | null)?.nieuw;
  const [original, setOriginal] = useState<Tasting>();
  const [draft, setDraft] = useState<Draft>({ cheeseId: cheeseId ?? '', date: today(), rating: 0, tags: [], pairing: [] });
  const [customTag, setCustomTag] = useState('');
  const account = useAccount();

  useEffect(() => {
    if (!tastingId) {
      // Een nieuw proefmoment deel je zoals de vorige keer; de allereerste keer staat delen uit.
      shareDefault().then((v) => setDraft((d) => (d.shared === undefined ? { ...d, shared: !!v } : d)));
      return;
    }
    db.tastings.get(tastingId).then((t) => {
      if (!t) return;
      setOriginal(t);
      setDraft(t);
    });
  }, [tastingId]);

  const cheese = useLiveQuery(() => (draft.cheeseId ? db.cheeses.get(draft.cheeseId) : undefined), [draft.cheeseId]);
  const pieces = useLiveQuery(async () => {
    const [ps, shops] = await Promise.all([db.purchases.where('cheeseId').equals(draft.cheeseId).toArray(), db.shops.toArray()]);
    const names = new Map(shops.map((s) => [s.id, s.name]));
    return alive(ps)
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((p) => ({ p, label: [formatDate(p.date), p.shopId && names.get(p.shopId)].filter(Boolean).join(' · ') }));
  }, [draft.cheeseId]);

  // Een nieuw proefmoment hoort standaard bij het laatst gekochte stuk.
  const purchaseId = !tastingId && draft.purchaseId === undefined ? pieces?.[0]?.p.id : draft.purchaseId;
  const piece = pieces?.find((x) => x.p.id === purchaseId)?.p;
  const age = piece ? ageOn(piece, draft.date) : undefined;

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const setProfile = (k: keyof TasteProfile, v?: number) => set('profile', { ...draft.profile, [k]: v });

  const allKnownTags = TAG_GROUPS.flatMap((g) => g.tags);
  const extraTags = draft.tags.filter((t) => !allKnownTags.includes(t));

  function addCustomTag() {
    const t = customTag.trim().toLowerCase();
    if (t && !draft.tags.includes(t)) set('tags', [...draft.tags, t]);
    setCustomTag('');
  }

  // Delen kan alleen met een naam en voor een kaas uit de catalogus; dan staat de schakelaar in beeld.
  const canShare = account.status === 'lid' && !!cheese && !!cheeseKeyOf(cheese);

  async function submit() {
    // Zonder schakelaar in beeld verandert er niets aan delen.
    const shared = canShare ? !!draft.shared : original?.shared;
    const row = { ...draft, ...(purchaseId ? { purchaseId } : {}), shared };
    if (original) await save(db.tastings, { ...original, ...row });
    else await create(db.tastings, row);
    if (canShare && !original) await setShareDefault(!!draft.shared);
    if (row.shared || original?.shared) syncReviews();
    // Via de plusknop: door naar de kaas met je nieuwe proefnotitie. Anders terug naar waar je vandaan kwam.
    if (fresh && row.cheeseId) navigate(`/kaas/${row.cheeseId}`, { replace: true });
    else navigate(-1);
  }

  async function remove() {
    if (!original || !confirm(original.shared ? 'Dit proefmoment verwijderen? De gedeelde recensie verdwijnt dan ook.' : 'Dit proefmoment verwijderen?')) return;
    await softDelete(db.tastings, original.id);
    if (original.shared) syncReviews();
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

      {pieces && pieces.length > 0 && (
        <Section title="Welk stuk?">
          {pieces.length > 1 && (
            <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
              {pieces.map(({ p, label }) => (
                <Chip key={p.id} selected={purchaseId === p.id} onClick={() => set('purchaseId', p.id)}>
                  {label}
                </Chip>
              ))}
            </div>
          )}
          {pieces.length === 1 && <p className="mb-2 text-sm text-muted">Gekocht {pieces[0].label}</p>}
          <AgeBadge age={age} gouda={cheese?.isGouda} prefix="Leeftijd bij het eten: " />
        </Section>
      )}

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
        <div className="mt-4">
          <Field label="Erbij gedronken">
            <Input value={draft.drink ?? ''} onChange={(e) => set('drink', e.target.value || undefined)} placeholder="bv. Chablis 2022 of een tripel" maxLength={120} />
          </Field>
        </div>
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

      <div className="mt-7 empty:hidden">
        <ShareCard cheese={cheese} value={!!draft.shared} onChange={(v) => set('shared', v)} />
      </div>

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
