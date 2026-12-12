import { Heart, MapPin, Pencil, Plus, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { create, db, save, softDelete } from '../db/db';
import { type Board, useBoard } from '../db/queries';
import type { Shop } from '../db/types';
import { t, tn } from '../i18n';
import { average, formatDate, formatEuro, formatRating } from '../lib/format';
import { Button, Chip, Field, IconButton, Input, Textarea } from '../ui/controls';
import { CheeseThumb } from '../ui/CheeseThumb';
import { Card, EmptyState, Page, Section } from '../ui/layout';
import { Stars } from '../ui/Stars';
import { ask } from '../ui/ask';

function shopStats(board: Board, shopId: string) {
  const bought = board.summaries.flatMap((s) => s.purchases.filter((p) => p.shopId === shopId).map((p) => ({ s, p })));
  const ratings = bought.flatMap(({ s, p }) => s.tastings.filter((t) => t.purchaseId === p.id).map((t) => t.rating));
  return { bought: bought.sort((a, b) => b.p.date.localeCompare(a.p.date)), avg: average(ratings) };
}

/** Een eigen kaasboer (waar je koopt), met wat je er kocht. */
interface ShopRow {
  shop: Shop;
  bought: number;
  avg?: number;
}

function useShopRows(): ShopRow[] | undefined {
  const board = useBoard();
  return board?.shops.map((shop) => {
    const { bought, avg } = shopStats(board, shop.id);
    return { shop, bought: bought.length, avg };
  });
}

/** Oude links naar Kaasboeren: je eigen kaasboeren staan nu onder Mijn kazen, alle makers onder Ontdekken. */
export function ShopList() {
  return <Navigate to="/plank?tab=kaasboeren" replace />;
}

/** Tab onder Mijn kazen: de kaasboeren waar jij koopt, favorieten voorop, met wat je er kocht en hoe je het vond. */
export function ShopsTab() {
  const rows = useShopRows();
  const navigate = useNavigate();
  if (!rows) return null;
  const sorted = [...rows].sort((a, b) => Number(!!b.shop.favorite) - Number(!!a.shop.favorite) || b.bought - a.bought || a.shop.name.localeCompare(b.shop.name, 'nl'));
  return (
    <>
      {rows.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">{tn(rows.length, '{n} kaasboer', '{n} kaasboeren')}</p>
          <Button variant="secondary" size="sm" onClick={() => navigate('/kaasboer/nieuw')}>
            <Plus size={16} /> {t('Kaasboer toevoegen')}
          </Button>
        </div>
      )}
      {rows.length === 0 ? (
        <EmptyState
          icon={<Store />}
          title={t('Nog geen kaasboeren')}
          action={
            <div className="flex flex-col gap-3">
              <Button onClick={() => navigate('/kaasboer/nieuw')}>{t('Kaasboer toevoegen')}</Button>
              <Button variant="secondary" onClick={() => navigate('/?wat=makers')}>
                {t('Ontdek kaasmakers')}
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.map(({ shop, bought, avg }) => (
            <button
              key={shop.id}
              type="button"
              onClick={() => navigate(`/kaasboer/${shop.id}`)}
              className="flex items-center gap-3 rounded-card bg-paper px-4 py-3.5 text-left transition hover:bg-[#ece7de] active:scale-[0.99]"
            >
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${shop.favorite ? 'bg-wax/10 text-wax' : 'bg-white text-crust'}`}>
                {shop.favorite ? <Heart size={20} fill="currentColor" /> : <Store size={20} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold text-crust">{shop.name}</span>
                <span className="block truncate text-[13px] text-muted">
                  {[shop.place, tn(bought, '{n} aankoop', '{n} aankopen')].filter(Boolean).join(' · ')}
                </span>
              </span>
              {avg !== undefined && <span className="text-[16px] font-bold text-wax">{formatRating(avg)}</span>}
            </button>
          ))}
        </div>
      )}
      {rows.length > 0 && (
        <button type="button" onClick={() => navigate('/?wat=makers')} className="mt-6 text-[15px] font-semibold text-crust underline-offset-4 hover:underline">
          {t('Alle kaasmakers')} →
        </button>
      )}
    </>
  );
}

export function ShopDetail() {
  const { id } = useParams();
  const board = useBoard();
  const navigate = useNavigate();
  if (!board) return null;
  const shop = board.shopById.get(id!);
  if (!shop)
    return (
      <Page back title={t('Kaasboer')}>
        <EmptyState icon={<Store />} title={t('Niet gevonden')} />
      </Page>
    );
  const { bought, avg } = shopStats(board, shop.id);

  return (
    <Page
      back
      title={shop.name}
      actions={
        <>
          <IconButton label={shop.favorite ? t('Geen favoriet meer') : t('Favoriet')} onClick={() => save(db.shops, { ...shop, favorite: !shop.favorite || undefined })}>
            <Heart size={22} className={shop.favorite ? 'text-wax' : ''} fill={shop.favorite ? 'currentColor' : 'none'} />
          </IconButton>
          <IconButton label={t('Bewerken')} onClick={() => navigate(`/kaasboer/${shop.id}/bewerken`)}>
            <Pencil size={20} />
          </IconButton>
        </>
      }
    >
      {shop.place && (
        <p className="flex items-center gap-1.5 text-muted">
          <MapPin size={16} /> {shop.place}
        </p>
      )}
      {avg !== undefined && (
        <Card className="mt-4 flex items-center gap-4 p-4">
          <div className="font-serif text-4xl text-crust">{formatRating(avg)}</div>
          <div>
            <Stars value={avg} size={20} />
            <div className="mt-1 text-sm text-muted">{t('gemiddeld')}</div>
          </div>
        </Card>
      )}
      {shop.note && <p className="mt-4 whitespace-pre-line text-crust">{shop.note}</p>}

      <Section title={t('Hier gekocht')}>
        {bought.length === 0 ? (
          <p className="text-muted">{t('Nog niets gekocht.')}</p>
        ) : (
          <div className="space-y-3">
            {bought.map(({ s, p }) => {
              const ratings = s.tastings.filter((x) => x.purchaseId === p.id).map((x) => x.rating);
              const r = average(ratings);
              return (
                <Card key={p.id} className="flex items-center gap-3 p-3" onClick={() => navigate(`/kaas/${s.cheese.id}`)}>
                  <CheeseThumb cheese={s.cheese} className="h-14 w-14 shrink-0 rounded-xl text-[0.8rem]" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-crust">{s.cheese.name}</div>
                    <div className="truncate text-sm text-muted">
                      {[formatDate(p.date), p.pricePaid && formatEuro(p.pricePaid), p.pricePerKg && `${formatEuro(p.pricePerKg)}/kg`].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  {r !== undefined ? <Stars value={r} size={14} showNumber /> : <span className="text-sm text-muted">{t('nog niet geproefd')}</span>}
                </Card>
              );
            })}
          </div>
        )}
      </Section>
    </Page>
  );
}

export function ShopForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [original, setOriginal] = useState<Shop>();
  const [draft, setDraft] = useState<Pick<Shop, 'name' | 'place' | 'note' | 'favorite'>>({ name: '', favorite: params.has('favoriet') || undefined });

  useEffect(() => {
    if (!id) return;
    db.shops.get(id).then((s) => {
      if (!s) return;
      setOriginal(s);
      setDraft(s);
    });
  }, [id]);

  async function submit() {
    const row = { ...draft, name: draft.name.trim() };
    if (original) await save(db.shops, { ...original, ...row });
    else await create(db.shops, row);
    navigate(-1);
  }

  async function remove() {
    if (!original || !(await ask({ title: t('“{naam}” verwijderen?', { naam: original.name }), ok: t('Verwijderen'), danger: true }))) return;
    await softDelete(db.shops, original.id);
    navigate('/plank?tab=kaasboeren', { replace: true });
  }

  return (
    <Page
      back
      title={original ? t('Kaasboer bewerken') : t('Nieuwe kaasboer')}
      footer={
        <Button className="flex-1" disabled={!draft.name.trim()} onClick={submit}>
          {t('Opslaan')}
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label={t('Naam')}>
          <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoCapitalize="words" placeholder={t('bv. De Kaaskamer')} />
        </Field>
        <Field label={t('Plaats')}>
          <Input value={draft.place ?? ''} onChange={(e) => setDraft({ ...draft, place: e.target.value || undefined })} placeholder={t('bv. Utrecht, markt op zaterdag')} />
        </Field>
        <Field label={t('Notitie')}>
          <Textarea value={draft.note ?? ''} onChange={(e) => setDraft({ ...draft, note: e.target.value || undefined })} placeholder={t('Specialiteiten, openingstijden…')} />
        </Field>
        <Chip selected={!!draft.favorite} onClick={() => setDraft({ ...draft, favorite: !draft.favorite || undefined })}>
          <span className="inline-flex items-center gap-1.5">
            <Heart size={16} fill={draft.favorite ? 'currentColor' : 'none'} /> {t('Favoriete kaasboer')}
          </span>
        </Chip>
      </div>
      {original && (
        <Section>
          <Button variant="danger" size="md" className="w-full" onClick={remove}>
            {t('Kaasboer verwijderen')}
          </Button>
        </Section>
      )}
    </Page>
  );
}
