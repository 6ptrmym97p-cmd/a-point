import { ChevronRight, Heart, MapPin, Pencil, Plus, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { create, db, save, softDelete } from '../db/db';
import { type Board, useBoard } from '../db/queries';
import type { Shop } from '../db/types';
import { average, formatDate, formatEuro, formatRating } from '../lib/format';
import { Button, Chip, Field, IconButton, Input, Textarea } from '../ui/controls';
import { CheeseThumb } from '../ui/CheeseThumb';
import { Card, EmptyState, Page, Section } from '../ui/layout';
import { Stars } from '../ui/Stars';

function shopStats(board: Board, shopId: string) {
  const bought = board.summaries.flatMap((s) => s.purchases.filter((p) => p.shopId === shopId).map((p) => ({ s, p })));
  const ratings = bought.flatMap(({ s, p }) => s.tastings.filter((t) => t.purchaseId === p.id).map((t) => t.rating));
  return { bought: bought.sort((a, b) => b.p.date.localeCompare(a.p.date)), avg: average(ratings) };
}

export function ShopList() {
  const board = useBoard();
  const navigate = useNavigate();
  if (!board) return null;
  return (
    <Page
      wide
      title="Kaasboeren"
      actions={
        <IconButton label="Kaasboer toevoegen" onClick={() => navigate('/kaasboer/nieuw')}>
          <Plus size={24} />
        </IconButton>
      }
    >
      {board.shops.length === 0 ? (
        <EmptyState
          icon={<Store size={34} />}
          title="Nog geen kaasboeren"
          text="Ze verschijnen hier vanzelf zodra je bij het toevoegen van een kaas een kaasboer kiest."
          action={<Button onClick={() => navigate('/kaasboer/nieuw')}>Kaasboer toevoegen</Button>}
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {[...board.shops].sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite)).map((shop) => {
            const { bought, avg } = shopStats(board, shop.id);
            return (
              <Card key={shop.id} className="flex items-center gap-4 p-4" onClick={() => navigate(`/kaasboer/${shop.id}`)}>
                <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${shop.favorite ? 'bg-wax/10 text-wax' : 'bg-curd-soft text-rind'}`}>
                  {shop.favorite ? <Heart size={22} fill="currentColor" /> : <Store size={22} />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-serif text-lg text-crust">{shop.name}</div>
                  <div className="truncate text-sm text-muted">
                    {[shop.place, `${bought.length} ${bought.length === 1 ? 'aankoop' : 'aankopen'}`].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {avg !== undefined && <span className="font-semibold text-crust tabular-nums">★ {formatRating(avg)}</span>}
                <ChevronRight size={20} className="text-muted" />
              </Card>
            );
          })}
        </div>
      )}
    </Page>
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
      <Page back title="Kaasboer">
        <EmptyState icon={<Store />} title="Niet gevonden" />
      </Page>
    );
  const { bought, avg } = shopStats(board, shop.id);

  return (
    <Page
      back
      title={shop.name}
      actions={
        <>
          <IconButton label={shop.favorite ? 'Geen favoriet meer' : 'Favoriet'} onClick={() => save(db.shops, { ...shop, favorite: !shop.favorite || undefined })}>
            <Heart size={22} className={shop.favorite ? 'text-wax' : ''} fill={shop.favorite ? 'currentColor' : 'none'} />
          </IconButton>
          <IconButton label="Bewerken" onClick={() => navigate(`/kaasboer/${shop.id}/bewerken`)}>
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
          <div className="font-serif text-4xl text-crust tabular-nums">{formatRating(avg)}</div>
          <div>
            <Stars value={avg} size={20} />
            <div className="mt-1 text-sm text-muted">gemiddeld voor kaas van hier</div>
          </div>
        </Card>
      )}
      {shop.note && <p className="mt-4 whitespace-pre-line text-crust">{shop.note}</p>}

      <Section title="Hier gekocht">
        {bought.length === 0 ? (
          <p className="text-muted">Nog niets gekocht bij deze kaasboer.</p>
        ) : (
          <div className="space-y-3">
            {bought.map(({ s, p }) => {
              const ratings = s.tastings.filter((t) => t.purchaseId === p.id).map((t) => t.rating);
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
                  {r !== undefined ? <Stars value={r} size={14} showNumber /> : <span className="text-sm text-muted">nog niet geproefd</span>}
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
    if (!original || !confirm(`"${original.name}" verwijderen? Je aankopen blijven bestaan, zonder kaasboer.`)) return;
    await softDelete(db.shops, original.id);
    navigate('/kaasboeren', { replace: true });
  }

  return (
    <Page
      back
      title={original ? 'Kaasboer bewerken' : 'Nieuwe kaasboer'}
      footer={
        <Button className="flex-1" disabled={!draft.name.trim()} onClick={submit}>
          Opslaan
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label="Naam">
          <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoCapitalize="words" placeholder="bv. De Kaaskamer" />
        </Field>
        <Field label="Plaats">
          <Input value={draft.place ?? ''} onChange={(e) => setDraft({ ...draft, place: e.target.value || undefined })} placeholder="bv. Utrecht, markt op zaterdag" />
        </Field>
        <Field label="Notitie">
          <Textarea value={draft.note ?? ''} onChange={(e) => setDraft({ ...draft, note: e.target.value || undefined })} placeholder="Wat is er lekker of leuk? Specialiteiten, openingstijden…" />
        </Field>
        <Chip selected={!!draft.favorite} onClick={() => setDraft({ ...draft, favorite: !draft.favorite || undefined })}>
          <span className="inline-flex items-center gap-1.5">
            <Heart size={16} fill={draft.favorite ? 'currentColor' : 'none'} /> Favoriete kaasboer
          </span>
        </Chip>
      </div>
      {original && (
        <Section>
          <Button variant="danger" size="md" className="w-full" onClick={remove}>
            Kaasboer verwijderen
          </Button>
        </Section>
      )}
    </Page>
  );
}
