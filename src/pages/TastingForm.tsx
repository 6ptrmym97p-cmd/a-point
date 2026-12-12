import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { alive, create, db, save, softDelete } from '../db/db';
import type { TasteProfile, Tasting } from '../db/types';
import { ageOn } from '../lib/age';
import { formatDate, today } from '../lib/format';
import { AgeBadge } from '../ui/AgeBadge';
import { PAIRINGS, PROFILE_AXES, TAG_GROUPS, TEXTURES, word } from '../lib/labels';
import { t } from '../i18n';
import { Button, Chip, ChipMulti, ChipSelect, Field, Input, ProfileSlider, Textarea } from '../ui/controls';
import { Page, Section } from '../ui/layout';
import { StarInput } from '../ui/Stars';
import { setShareDefault, shareDefault, syncReviews, useAccount } from '../lib/social';
import { cheeseKeyOf } from '../lib/social/review';
import { ShareCard } from '../ui/Social';
import { ask } from '../ui/ask';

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
  const extraTags = draft.tags.filter((x) => !allKnownTags.includes(x));

  function addCustomTag() {
    const tag = customTag.trim().toLowerCase();
    if (tag && !draft.tags.includes(tag)) set('tags', [...draft.tags, tag]);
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
    // De kaaspagina zegt dan even dat het is opgeslagen, met een grapje.
    if (fresh && row.cheeseId) navigate(`/kaas/${row.cheeseId}`, { replace: true, state: { melding: row.shared ? 'gedeeld' : 'opgeslagen' } });
    else navigate(-1);
  }

  async function remove() {
    if (
      !original ||
      !(await ask({
        title: original.shared ? t('Dit proefmoment en de gedeelde recensie verwijderen?') : t('Dit proefmoment verwijderen?'),
        ok: t('Verwijderen'),
        danger: true,
      }))
    )
      return;
    await softDelete(db.tastings, original.id);
    if (original.shared) syncReviews();
    navigate(-1);
  }

  return (
    <Page
      back
      title={cheese?.name ?? t('Proefmoment')}
      footer={
        <Button className="flex-1" disabled={!draft.rating} onClick={submit}>
          {original ? t('Opslaan') : t('Proefmoment opslaan')}
        </Button>
      }
    >
      <div className="py-4">
        <StarInput value={draft.rating} onChange={(v) => set('rating', v)} />
      </div>

      <Field label={t('Gegeten op')}>
        <Input type="date" value={draft.date} onChange={(e) => set('date', e.target.value || today())} />
      </Field>

      {pieces && pieces.length > 0 && (
        <Section title={t('Welk stuk?')}>
          {pieces.length > 1 && (
            <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
              {pieces.map(({ p, label }) => (
                <Chip key={p.id} selected={purchaseId === p.id} onClick={() => set('purchaseId', p.id)}>
                  {label}
                </Chip>
              ))}
            </div>
          )}
          {pieces.length === 1 && <p className="mb-2 text-sm text-muted">{t('Gekocht {wanneer}', { wanneer: pieces[0].label })}</p>}
          <AgeBadge age={age} gouda={cheese?.isGouda} prefix={`${t('Leeftijd bij het eten')}: `} />
        </Section>
      )}

      <Section title={t('Smaakprofiel')}>
        <div className="space-y-3">
          {PROFILE_AXES.map((a) => (
            <ProfileSlider
              key={a.key}
              left={t(a.left)}
              right={t(a.right)}
              value={draft.profile?.[a.key]}
              onChange={(v) => setProfile(a.key, v)}
            />
          ))}
        </div>
      </Section>

      <Section title={t('Smaaknoten')}>
        <div className="space-y-4">
          {TAG_GROUPS.map((g) => (
            <div key={g.name}>
              <div className="mb-2 text-sm font-medium text-muted">{t(g.name)}</div>
              <ChipMulti options={g.tags} label={word} value={draft.tags} onChange={(v) => set('tags', v)} />
            </div>
          ))}
          {extraTags.length > 0 && <ChipMulti options={extraTags} value={draft.tags} onChange={(v) => set('tags', v)} />}
          <div className="flex gap-2">
            <Input
              value={customTag}
              onChange={(e) => setCustomTag(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustomTag())}
              placeholder={t('Eigen smaaknoot')}
            />
            <Button variant="secondary" size="md" className="h-12 shrink-0 whitespace-nowrap" onClick={addCustomTag} disabled={!customTag.trim()}>
              {t('Voeg toe')}
            </Button>
          </div>
        </div>
      </Section>

      <Section title={t('Textuur')}>
        <ChipSelect options={TEXTURES.map((x) => ({ value: x, label: t(x) }))} value={draft.texture} onChange={(v) => set('texture', v)} />
      </Section>

      <Section title={t('Waarbij')}>
        <ChipMulti options={PAIRINGS} label={word} value={draft.pairing} onChange={(v) => set('pairing', v)} />
        <div className="mt-4">
          <Field label={t('Erbij gedronken')}>
            <Input value={draft.drink ?? ''} onChange={(e) => set('drink', e.target.value || undefined)} placeholder={t('bv. Chablis 2022 of een tripel')} maxLength={120} />
          </Field>
        </div>
      </Section>

      <Section>
        <div className="space-y-4">
          <Field label={t('Met wie')}>
            <Input value={draft.company ?? ''} onChange={(e) => set('company', e.target.value || undefined)} placeholder={t('bv. Anna en Sem')} />
          </Field>
          <Field label={t('Notities')}>
            <Textarea value={draft.notes ?? ''} onChange={(e) => set('notes', e.target.value || undefined)} placeholder={t('Hoe was hij?')} />
          </Field>
        </div>
      </Section>

      <div className="mt-7 empty:hidden">
        <ShareCard cheese={cheese} value={!!draft.shared} onChange={(v) => set('shared', v)} />
      </div>

      {original && (
        <Section>
          <Button variant="danger" size="md" className="w-full" onClick={remove}>
            {t('Proefmoment verwijderen')}
          </Button>
        </Section>
      )}
    </Page>
  );
}
