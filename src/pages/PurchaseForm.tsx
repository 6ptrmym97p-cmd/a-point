import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { create, db, save, softDelete } from '../db/db';
import type { Purchase } from '../db/types';
import { decodeKaasmerk } from '../decoders';
import { t } from '../i18n';
import { formatDate, today } from '../lib/format';
import { AgeInput } from '../ui/AgeInput';
import { Button, Field, Input, Textarea } from '../ui/controls';
import { Page, Section } from '../ui/layout';
import { resolveShop } from '../lib/shops';
import { ShopPicker } from '../ui/ShopPicker';
import { ask } from '../ui/ask';

type Draft = Omit<Purchase, 'id' | 'createdAt' | 'updatedAt'>;

export default function PurchaseForm() {
  const { cheeseId, purchaseId } = useParams();
  const navigate = useNavigate();
  const [original, setOriginal] = useState<Purchase>();
  const [draft, setDraft] = useState<Draft>({ cheeseId: cheeseId ?? '', date: today() });
  const [newShop, setNewShop] = useState('');

  useEffect(() => {
    if (!purchaseId) return;
    db.purchases.get(purchaseId).then((p) => {
      if (!p) return;
      setOriginal(p);
      setDraft(p);
    });
  }, [purchaseId]);

  const decoded = draft.kaasmerkCode ? decodeKaasmerk(draft.kaasmerkCode) : undefined;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  async function submit() {
    const row = { ...draft, shopId: await resolveShop(draft.shopId, newShop) };
    if (original) await save(db.purchases, { ...original, ...row });
    else await create(db.purchases, row);
    navigate(-1);
  }

  async function remove() {
    if (!original || !(await ask({ title: t('Deze aankoop verwijderen?'), ok: t('Verwijderen'), danger: true }))) return;
    await softDelete(db.purchases, original.id);
    navigate(-1);
  }

  return (
    <Page
      back
      title={original ? t('Aankoop bewerken') : t('Nieuwe aankoop')}
      footer={
        <Button className="flex-1" onClick={submit}>
          {t('Opslaan')}
        </Button>
      }
    >
      <Field label={t('Gekocht op')}>
        <Input type="date" value={draft.date} onChange={(e) => set('date', e.target.value || today())} />
      </Field>

      <Section title={t('Kaasboer')}>
        <ShopPicker value={draft.shopId} onChange={(v) => set('shopId', v)} newName={newShop} onNewName={setNewShop} />
      </Section>

      <Section title={t('Leeftijd bij aankoop')}>
        <AgeInput
          key={`${original?.id}-${!!draft.productionDate}`}
          value={{ statedAge: draft.statedAge, productionDate: draft.productionDate }}
          onChange={(v) => setDraft((d) => ({ ...d, statedAge: v.statedAge, productionDate: v.productionDate }))}
        />
      </Section>

      <Section>
        <div className="space-y-4">
          <Field label={t('Betaald in totaal (€)')}>
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              min={0}
              value={draft.pricePaid ?? ''}
              onChange={(e) => set('pricePaid', e.target.value ? Number(e.target.value.replace(',', '.')) : undefined)}
              placeholder={t('bv. 8,40')}
            />
          </Field>
          <Field label={t('Prijs per kg (€)')}>
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              min={0}
              value={draft.pricePerKg ?? ''}
              onChange={(e) => set('pricePerKg', e.target.value ? Number(e.target.value.replace(',', '.')) : undefined)}
              placeholder={t('bv. 32,50')}
            />
          </Field>
          <Field label={t('Seizoen of melkperiode')}>
            <Input value={draft.milkPeriod ?? ''} onChange={(e) => set('milkPeriod', e.target.value || undefined)} placeholder={t('bv. zomermelk, alpage')} />
          </Field>
          <Field label={t('Batchcode / kaasmerk')}>
            <Input value={draft.kaasmerkCode ?? ''} onChange={(e) => set('kaasmerkCode', e.target.value || undefined)} autoCapitalize="characters" />
          </Field>
          {decoded && decoded.date !== draft.productionDate && (
            <Button variant="secondary" size="sm" onClick={() => setDraft((d) => ({ ...d, productionDate: decoded.date, statedAge: undefined }))}>
              {t('Gebruik productiedatum {datum}', { datum: formatDate(decoded.date) })} ({decoded.decoder})
            </Button>
          )}
          <Field label={t('Notitie')}>
            <Textarea value={draft.notes ?? ''} onChange={(e) => set('notes', e.target.value || undefined)} />
          </Field>
        </div>
      </Section>

      {original && (
        <Section>
          <Button variant="danger" size="md" className="w-full" onClick={remove}>
            {t('Aankoop verwijderen')}
          </Button>
        </Section>
      )}
    </Page>
  );
}
