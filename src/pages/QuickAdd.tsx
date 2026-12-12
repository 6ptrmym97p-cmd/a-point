import { History, ShoppingBag, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { alive, create, db, save } from '../db/db';
import type { Cheese, MilkTreatment } from '../db/types';
import { addToUserCatalog, fromCatalog, loadCatalog, type Suggestion } from '../lib/catalog';
import { canonicalId } from '../lib/catalogOverlay';
import { grapje } from '../lib/grapje';
import { lookupBatch, type BatchMatch } from '../lib/batch';
import { formatStatedAge } from '../lib/age';
import { t } from '../i18n';
import { formatDate, today } from '../lib/format';
import { houseOf, sameHouse } from '../lib/house';
import { findMaker, makerById, makerOfEntry } from '../lib/makers';
import { MakerPicker } from '../ui/MakerPicker';
import { addPhoto, type Compressed, useObjectUrl } from '../lib/images';
import { AgeInput, type AgeValue } from '../ui/AgeInput';
import { Banner } from '../ui/Banner';
import { Button, Chip, ChipSelect, Field, IconButton, Input } from '../ui/controls';
import { MILK_TREATMENTS } from '../lib/labels';
import { List, ListRow, Page, Section } from '../ui/layout';
import { NameAutocomplete } from '../ui/NameAutocomplete';
import { PhotoInput } from '../ui/PhotoInput';
import { resolveShop } from '../lib/shops';
import { ShopPicker } from '../ui/ShopPicker';

/**
 * De plusknop: een nieuwe proefnotitie. Kies de kaas (en wat je weet van de aankoop) en ga door naar proeven.
 * Via Gekocht, Kaas van dit huis of de verlanglijst is het een aankoop: dan blijft het bij Opslaan.
 */
export default function QuickAdd() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const tasting = !params.get('catalogus') && !params.get('maker') && !params.get('naam');
  // Via "Gekocht" op je verlanglijst: een grapje boven het formulier.
  const [boughtJoke] = useState(() => (params.get('gekocht') ? grapje('gekocht') : undefined));
  // Bij een proefnotitie eerst alleen naam en maker; de aankoop klap je open. Bij "Gekocht" staat alles er meteen.
  const [details, setDetails] = useState(!tasting);
  const [name, setName] = useState(params.get('naam') ?? '');
  const [picked, setPicked] = useState<Suggestion>();
  // Via "Kaas van dit huis" komt het maker-id mee; anders mag er ook een naam in staan.
  const [maker, setMaker] = useState(() => makerById(params.get('maker') ?? undefined)?.name ?? params.get('maker') ?? '');
  const [shopId, setShopId] = useState<string>();
  const [newShop, setNewShop] = useState('');
  const [age, setAge] = useState<AgeValue>({});
  const [photo, setPhoto] = useState<Compressed>();
  const photoUrl = useObjectUrl(photo?.blob);
  const [treatment, setTreatment] = useState<MilkTreatment>();
  const [price, setPrice] = useState('');
  const [perKg, setPerKg] = useState(false);
  const [batch, setBatch] = useState('');
  const [match, setMatch] = useState<BatchMatch>();
  const [ageKey, setAgeKey] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = params.get('catalogus');
    if (!id) return;
    loadCatalog().then((all) => {
      const entry = all.find((e) => e.id === canonicalId(id));
      if (entry) pick({ kind: 'catalog', entry, own: id.startsWith('u:') });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let current = true;
    lookupBatch(batch).then((m) => current && setMatch(m));
    return () => {
      current = false;
    };
  }, [batch]);

  function priceFields() {
    const n = Number(price.replace(',', '.'));
    if (!price.trim() || !(n > 0)) return {};
    return perKg ? { pricePerKg: n } : { pricePaid: n };
  }

  function applyMatch(m: BatchMatch) {
    if (m.cheese) pick({ kind: 'cheese', cheese: m.cheese });
    if (m.productionDate || m.statedAge) {
      setAge({ productionDate: m.productionDate, statedAge: m.productionDate ? undefined : m.statedAge });
      setAgeKey((k) => k + 1);
    }
    setMatch(undefined);
  }

  function pick(s: Suggestion) {
    setPicked(s);
    if (s.kind === 'cheese') {
      setName(s.cheese.name);
      setMaker(s.cheese.maker ?? '');
      setTreatment(s.cheese.milkTreatment);
    } else {
      setName(s.entry.name);
      const m = makerOfEntry(s.entry);
      if (m && !maker.trim()) setMaker(m.name);
    }
  }

  function changeName(v: string) {
    setName(v);
    setPicked(undefined);
  }

  async function findOrCreateCheese(): Promise<Cheese> {
    const c = await findOrCreateCheeseBase();
    if (treatment && treatment !== c.milkTreatment) {
      const next = { ...c, milkTreatment: treatment };
      await save(db.cheeses, next);
      return next;
    }
    return c;
  }

  /**
   * Een kaas op je plank is een kaas van één huis (maker of affineur), zoals een wijn van één domaine.
   * Zelfde kaas en zelfde huis: nieuwe aankoop. Ander huis: een aparte kaas, zodat je ze kunt vergelijken.
   */
  async function findOrCreateCheeseBase(): Promise<Cheese> {
    // Alleen een huis uit de lijst telt; een vrij ingetypte naam niet (die stel je voor aan de beheerder).
    // Een oude, zelf ingevulde naam van een kaas op je plank blijft staan als je hem niet verandert.
    const typed = maker.trim();
    const known = findMaker(typed);
    const legacy = picked?.kind === 'cheese' && typed && typed === picked.cheese.maker?.trim();
    const house = known ? { maker: known.name, makerId: known.id } : legacy ? { maker: typed, makerId: undefined } : { maker: undefined, makerId: undefined };
    if (picked?.kind === 'cheese') {
      const c = picked.cheese;
      if (!house.maker || sameHouse(c, house)) return c;
      if (!houseOf(c)) {
        // Het huis was nog onbekend: nu vullen we het in.
        const next = { ...c, ...house };
        await save(db.cheeses, next);
        return next;
      }
      const { name: n, catalogId, country, region, milkAnimal, style, pdo, isGouda, milkTreatment } = c;
      return create(db.cheeses, { name: n, catalogId, country, region, milkAnimal, style, pdo, isGouda, milkTreatment, ...house });
    }
    if (picked?.kind === 'catalog') {
      // Ligt deze kaas van dit huis al op je plank? Dan wordt het daar een aankoop bij.
      const mine = alive(await db.cheeses.filter((c) => c.catalogId === picked.entry.id).toArray());
      const existing = mine.find((c) => sameHouse(c, house));
      if (existing) return existing;
    }
    const base = picked?.kind === 'catalog' ? fromCatalog(picked.entry) : {};
    let c = await create(db.cheeses, { ...base, name: name.trim(), ...house });
    if (!picked) {
      c = { ...c, catalogId: await addToUserCatalog(c) };
      await save(db.cheeses, c);
    }
    return c;
  }

  /** Iets ingevuld over de aankoop? Bij een proefnotitie is dat vrijwillig. */
  const bought = !!(shopId || newShop.trim() || age.statedAge?.value || age.productionDate || batch.trim() || price.trim());

  async function submit(taste: boolean) {
    setBusy(true);
    try {
      const cheese = await findOrCreateCheese();
      if (!tasting || bought)
        await create(db.purchases, {
          cheeseId: cheese.id,
          date: today(),
          shopId: await resolveShop(shopId, newShop),
          statedAge: age.statedAge?.value ? age.statedAge : undefined,
          productionDate: age.productionDate,
          kaasmerkCode: batch.trim() || undefined,
          ...priceFields(),
        });
      if (photo) await addPhoto(cheese.id, 'kaas', photo);
      // Na een nieuwe proefnotitie kom je op de kaas uit (state.nieuw), niet terug bij het lege formulier.
      navigate(taste ? `/kaas/${cheese.id}/proef` : `/kaas/${cheese.id}`, { replace: true, state: taste ? { nieuw: true } : undefined });
    } finally {
      setBusy(false);
    }
  }

  // Het huis zoals het wordt opgeslagen: uit de lijst, of de oude eigen naam van een kaas op je plank.
  const chosenHouse =
    findMaker(maker.trim())?.name ?? (picked?.kind === 'cheese' && maker.trim() && maker.trim() === picked.cheese.maker?.trim() ? maker.trim() : '');

  return (
    <Page
      back
      title={tasting ? t('Nieuwe proefnotitie') : t('Kaas toevoegen')}
      footer={
        tasting ? (
          <>
            <Button variant="secondary" disabled={!name.trim() || busy} onClick={() => submit(false)}>
              {t('Alleen opslaan')}
            </Button>
            <Button className="flex-1" disabled={!name.trim() || busy} onClick={() => submit(true)}>
              {t('Proeven')}
            </Button>
          </>
        ) : (
          <Button className="flex-1" disabled={!name.trim() || busy} onClick={() => submit(false)}>
            {t('Opslaan')}
          </Button>
        )
      }
    >
      {boughtJoke && <Banner>{boughtJoke}</Banner>}
      <NameAutocomplete value={name} onChange={changeName} onPick={pick} picked={!!picked} />
      {name.trim() && !picked && <p className="mt-2 text-[13px] text-muted">{t('Nieuwe kaas')}</p>}
      {picked?.kind === 'cheese' && (
        <p className="mt-2 text-sm text-muted">
          {chosenHouse && houseOf(picked.cheese) && !sameHouse(picked.cheese, { maker: chosenHouse })
            ? t('Ander huis: wordt een aparte kaas.')
            : tasting && !bought
              ? t('Al op je plank.')
              : t('Al op je plank: nieuwe aankoop.')}
        </p>
      )}

      <div className="mt-4">
        <MakerPicker
          label={t('Maker of affineur')}
          value={maker}
          onChange={setMaker}
          legacy={picked?.kind === 'cheese' ? picked.cheese.maker : undefined}
          placeholder={t('Zoek een maker')}
        />
      </div>

      {details ? (
        <>
        <Section>
          <Field label={t('Batchcode / kaasmerk (optioneel)')}>
            <Input value={batch} onChange={(e) => setBatch(e.target.value)} placeholder={t('Code op etiket of kaasmerk')} autoCapitalize="characters" autoCorrect="off" />
          </Field>
          {match && (
            <button
              type="button"
              onClick={() => applyMatch(match)}
              className="mt-2 flex w-full items-center gap-3 rounded-card border border-herb/30 bg-herb/10 p-3 text-left active:scale-[0.99]"
            >
              <History size={22} className="shrink-0 text-herb" />
              <span className="flex-1 text-[15px] text-crust">
                {t('Bekende code')} ({match.source}):{' '}
                <span className="font-semibold">
                  {[
                    match.cheese?.name,
                    match.productionDate && t('gemaakt {datum}', { datum: formatDate(match.productionDate) }),
                    match.statedAge && t('nu ± {leeftijd}', { leeftijd: formatStatedAge(match.statedAge) }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              <span className="text-sm font-semibold text-herb">{t('Neem over')}</span>
            </button>
          )}
        </Section>

        <Section title={t('Foto')}>
          {photoUrl ? (
            <div className="relative">
              <img src={photoUrl} alt="" className="h-48 w-full rounded-card object-cover" />
              <IconButton label={t('Foto weghalen')} className="absolute top-2 right-2 bg-paper/90" onClick={() => setPhoto(undefined)}>
                <X size={20} />
              </IconButton>
            </div>
          ) : (
            <PhotoInput onPhoto={setPhoto} />
          )}
        </Section>

        <Section title={t('Kaasboer')}>
          <ShopPicker value={shopId} onChange={setShopId} newName={newShop} onNewName={setNewShop} />
        </Section>

        <Section title={t('Leeftijd')}>
          <AgeInput key={ageKey} value={age} onChange={setAge} />
        </Section>

        <Section title={t('Melk')}>
          <ChipSelect options={MILK_TREATMENTS} value={treatment} onChange={setTreatment} />
        </Section>

        <Section title={t('Betaald')}>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-32 shrink-0">
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="€ 0,00"
              aria-label={t('Prijs')}
            />
            </div>
            <Chip selected={!perKg} onClick={() => setPerKg(false)}>
              {t('Totaal')}
            </Chip>
            <Chip selected={perKg} onClick={() => setPerKg(true)}>
              {t('Per kg')}
            </Chip>
          </div>
        </Section>
        </>
      ) : (
        <List className="mt-6">
          <ListRow onClick={() => setDetails(true)} icon={<ShoppingBag />} title={t('Aankoop toevoegen')} detail={t('Kaasboer, leeftijd, prijs, foto')} />
        </List>
      )}

    </Page>
  );
}
