import { useLiveQuery } from 'dexie-react-hooks';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../db/db';
import type { CatalogEntry, Cheese, Maker, MakerKind, MilkAnimal, Rind, Style } from '../db/types';
import { loadCatalog } from '../lib/catalog';
import { communityEnabled, submitContribution } from '../lib/community';
import { cleanData, COMMUNITY_PREFIX, diffData, type ContributionData, type ContributionKind } from '../lib/community/merge';
import { normalize } from '../lib/format';
import { MILK_ANIMALS, RINDS, STYLES } from '../lib/labels';
import { t } from '../i18n';
import { findMaker, KIND_LABEL, makerById, makerOfEntry, MAKERS } from '../lib/makers';
import { Button, Chip, ChipSelect, Field, Input, Textarea } from '../ui/controls';
import { EmptyState, Page, Section } from '../ui/layout';
import { useMember } from '../ui/member';
import { SignInPrompt } from '../ui/SignInPrompt';

const KINDS = (Object.keys(KIND_LABEL) as MakerKind[]).map((k) => ({ value: k, get label() { return KIND_LABEL[k]; } }));

interface Form {
  name: string;
  country: string;
  region: string;
  place: string;
  web: string;
  kind?: MakerKind;
  milkAnimal?: MilkAnimal;
  style?: Style;
  rind?: Rind;
  raw: boolean;
  pdo: boolean;
  isGouda: boolean;
  /** Bij een kaas: de maker zoals ingetypt; een bekende maker wordt een vaste koppeling. */
  maker: string;
  /** Bij een kaas van een nieuwe maker: waar die zit. */
  makerPlace: string;
  makerRegion: string;
  makerKind?: MakerKind;
  note: string;
}

const EMPTY: Form = { name: '', country: '', region: '', place: '', web: '', raw: false, pdo: false, isGouda: false, maker: '', makerPlace: '', makerRegion: '', note: '' };

function fromEntry(e: CatalogEntry): Form {
  return {
    ...EMPTY,
    name: e.name,
    country: e.country ?? '',
    region: e.region ?? '',
    milkAnimal: e.milkAnimal,
    style: e.style,
    rind: e.rind,
    raw: !!e.raw,
    pdo: !!e.pdo,
    isGouda: !!e.isGouda,
    maker: makerOfEntry(e)?.name ?? '',
  };
}
function fromCheese(c: Cheese): Form {
  return {
    ...EMPTY,
    name: c.name,
    country: c.country ?? '',
    region: c.region ?? '',
    milkAnimal: c.milkAnimal,
    style: c.style,
    rind: c.rind,
    raw: c.milkTreatment === 'rauw',
    pdo: !!c.pdo,
    isGouda: !!c.isGouda,
    maker: makerById(c.makerId)?.name ?? c.maker ?? '',
  };
}
function fromMaker(m: Maker): Form {
  return { ...EMPTY, name: m.name, kind: m.kind, place: m.place ?? '', region: m.region ?? '', country: m.country ?? '', web: m.web ?? '' };
}

/**
 * Aanvullen op de gedeelde catalogus: een nieuwe kaas of maker, of een verbetering op een bestaande.
 * /aanvullen?wat=kaas|maker  &doel=<id> (verbeteren)  &naam=…  &maker=<makerId>  &van=<eigen kaas>
 */
export default function Contribute() {
  const [params] = useSearchParams();
  const { needsLogin, busy } = useMember();
  const kind: ContributionKind = params.get('wat') === 'maker' ? 'maker' : 'cheese';
  const target = params.get('doel') ?? undefined;
  const van = params.get('van') ?? undefined;
  const data = useLiveQuery(async () => ({ catalog: await loadCatalog(), cheese: van ? await db.cheeses.get(van) : undefined }), [van]);

  if (!communityEnabled)
    return (
      <Page back title={t('Aanvullen')}>
        <EmptyState icon={<TriangleAlert />} title={t('De gedeelde catalogus staat nog uit')} />
      </Page>
    );
  if (needsLogin)
    return (
      <Page back title={t('Aanvullen')}>
        {busy ? (
          <p className="mt-10 text-center text-muted">{t('Bezig met inloggen…')}</p>
        ) : (
          <SignInPrompt title={t('Log in om iets voor te stellen')} text={t('Een beheerder kijkt elk voorstel na.')} />
        )}
      </Page>
    );
  if (!data) return null;

  const entry = kind === 'cheese' && target ? data.catalog.find((e) => e.id === target) : undefined;
  const maker = kind === 'maker' && target ? makerById(target) : undefined;
  if (target && !entry && !maker)
    return (
      <Page back title={t('Aanvullen')}>
        <EmptyState icon={<TriangleAlert />} title={t('Niet gevonden')} />
      </Page>
    );

  const prefilled = makerById(params.get('maker') ?? undefined);
  const initial: Form = entry
    ? fromEntry(entry)
    : maker
      ? fromMaker(maker)
      : data.cheese
        ? fromCheese(data.cheese)
        : { ...EMPTY, name: params.get('naam') ?? '', maker: prefilled?.name ?? '', country: prefilled?.country ?? '', region: prefilled?.region ?? '' };

  // Een nieuw adres (andere kaas of maker) is een nieuw formulier.
  return <ContributeForm key={params.toString()} kind={kind} entry={entry} maker={maker} cheese={data.cheese} catalog={data.catalog} initial={initial} />;
}

function ContributeForm({
  kind,
  entry,
  maker,
  cheese,
  catalog,
  initial,
}: {
  kind: ContributionKind;
  entry?: CatalogEntry;
  maker?: Maker;
  cheese?: Cheese;
  catalog: CatalogEntry[];
  initial: Form;
}) {
  const navigate = useNavigate();
  const [f, setF] = useState<Form>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const editing = !!(entry || maker);
  const target = entry?.id ?? maker?.id;

  const countries = useMemo(() => {
    const c = new Map<string, number>();
    catalog.forEach((e) => e.country && c.set(e.country, (c.get(e.country) ?? 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => v);
  }, [catalog]);

  const knownMaker = kind === 'cheese' ? findMaker(f.maker) : undefined;
  const newMaker = kind === 'cheese' && f.maker.trim().length > 1 && !knownMaker;
  // Bestaat het al? Een nieuwe kaas met dezelfde naam (en maker), of een maker met dezelfde naam.
  const duplicate = editing
    ? undefined
    : kind === 'maker'
      ? findMaker(f.name)
      : catalog.find((e) => normalize(e.name) === normalize(f.name) && (!knownMaker || makerOfEntry(e)?.id === knownMaker.id) && !e.id.startsWith('u:'));

  function values(makerId: string | null): ContributionData {
    const s = (v: string) => v.trim() || null;
    return kind === 'maker'
      ? { name: s(f.name), kind: f.kind ?? null, place: s(f.place), region: s(f.region), country: s(f.country), web: s(f.web) }
      : {
          name: s(f.name),
          country: s(f.country),
          region: s(f.region),
          milkAnimal: f.milkAnimal ?? null,
          style: f.style ?? null,
          rind: f.rind ?? null,
          raw: f.raw,
          pdo: f.pdo,
          isGouda: f.isGouda,
          makerId,
        };
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (f.name.trim().length < 2) return setError(t('Vul een naam in.'));
    if (kind === 'maker' && f.web.trim() && !/^https?:\/\/\S+$/.test(f.web.trim())) return setError(t('Een website begint met https://'));
    setBusy(true);
    try {
      let makerId: string | null = knownMaker?.id ?? null;
      const current = entry ? { ...entry, makerId: makerOfEntry(entry)?.id } : maker;
      if (current && !newMaker && !Object.keys(diffData(current as unknown as Record<string, unknown>, cleanData(kind, values(makerId), true))).length) {
        setBusy(false);
        return setError(t('Je hebt nog niets veranderd.'));
      }
      if (newMaker) {
        // De nieuwe maker gaat mee als eigen voorstel; de kaas verwijst ernaar.
        const m = await submitContribution(
          {
            kind: 'maker',
            data: cleanData('maker', { name: f.maker, kind: f.makerKind, place: f.makerPlace, region: f.makerRegion, country: f.country }, false),
            note: f.note.trim() || undefined,
          },
          f.maker.trim(),
        );
        makerId = COMMUNITY_PREFIX + m.id;
      }
      const data: ContributionData = current
        ? diffData(current as unknown as Record<string, unknown>, cleanData(kind, values(makerId), true))
        : Object.fromEntries(Object.entries(cleanData(kind, values(makerId), false)).filter(([, v]) => v !== false));
      const label = editing ? t('Verbetering op {naam}', { naam: entry?.name ?? maker?.name ?? '' }) : f.name.trim();
      await submitContribution({ kind, target, data, note: f.note.trim() || undefined }, label, cheese?.id);
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <Page back title={t('Bedankt')}>
        <div className="mt-10 text-center">
          <CircleCheck size={48} className="mx-auto text-herb" />
          <h2 className="mt-4 font-serif text-[28px] text-crust">{t('Bedankt!')}</h2>
          <p className="mx-auto mt-2 max-w-sm text-[16px] text-muted">{t('Je voorstel wacht op nakijken.')}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Button variant="secondary" onClick={() => navigate('/aanvullingen', { replace: true })}>
              {t('Mijn voorstellen')}
            </Button>
            <Button onClick={() => navigate(-1)}>{t('Terug')}</Button>
          </div>
        </div>
      </Page>
    );

  const title = editing ? (kind === 'maker' ? t('Maker verbeteren') : t('Kaas verbeteren')) : kind === 'maker' ? t('Maker voorstellen') : t('Kaas toevoegen');
  return (
    <Page
      back
      title={title}
      footer={
        <Button className="flex-1" type="submit" form="aanvullen" disabled={busy}>
          {busy ? t('Versturen…') : t('Voorstel versturen')}
        </Button>
      }
    >
      <form id="aanvullen" onSubmit={submit} className="space-y-5">
        <Field label={t('Naam')}>
          <Input value={f.name} onChange={(e) => set('name', e.target.value)} autoCapitalize="words" maxLength={80} required />
        </Field>
        {duplicate && (
          <p className="flex items-start gap-2 rounded-xl bg-curd px-4 py-3 text-[15px] text-crust">
            <TriangleAlert size={18} className="mt-0.5 shrink-0" />
            <span>
              {t('Staat er misschien al in:')}{' '}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => navigate(kind === 'maker' ? `/maker/${duplicate.id}` : `/catalogus/${encodeURIComponent(duplicate.id)}`)}
              >
                {duplicate.name}
              </button>
              .
            </span>
          </p>
        )}

        {kind === 'maker' ? (
          <>
            <Field label={t('Soort huis')}>
              <ChipSelect options={KINDS} value={f.kind} onChange={(v) => set('kind', v)} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t('Plaats')}>
                <Input value={f.place} onChange={(e) => set('place', e.target.value)} autoCapitalize="words" maxLength={120} />
              </Field>
              <Field label={t('Provincie of streek')}>
                <Input value={f.region} onChange={(e) => set('region', e.target.value)} autoCapitalize="words" maxLength={120} />
              </Field>
            </div>
            <Field label={t('Land')}>
              <Input value={f.country} onChange={(e) => set('country', e.target.value)} list="landen" autoCapitalize="words" maxLength={120} />
            </Field>
            <Field label={t('Website')}>
              <Input value={f.web} onChange={(e) => set('web', e.target.value)} type="url" inputMode="url" placeholder="https://" maxLength={120} />
            </Field>
          </>
        ) : (
          <>
            <Field
              label={t('Maker')}
              hint={newMaker ? t('Nieuwe maker') : undefined}
            >
              <Input value={f.maker} onChange={(e) => set('maker', e.target.value)} list="makers" autoCapitalize="words" maxLength={80} />
            </Field>
            {newMaker && (
              <Section title={t('Over de nieuwe maker')}>
                <div className="space-y-5">
                  <ChipSelect options={KINDS} value={f.makerKind} onChange={(v) => set('makerKind', v)} />
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label={t('Plaats')}>
                      <Input value={f.makerPlace} onChange={(e) => set('makerPlace', e.target.value)} autoCapitalize="words" maxLength={120} />
                    </Field>
                    <Field label={t('Provincie of streek')}>
                      <Input value={f.makerRegion} onChange={(e) => set('makerRegion', e.target.value)} autoCapitalize="words" maxLength={120} />
                    </Field>
                  </div>
                </div>
              </Section>
            )}
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t('Land')}>
                <Input value={f.country} onChange={(e) => set('country', e.target.value)} list="landen" autoCapitalize="words" maxLength={120} />
              </Field>
              <Field label={t('Streek')}>
                <Input value={f.region} onChange={(e) => set('region', e.target.value)} autoCapitalize="words" maxLength={120} />
              </Field>
            </div>
            <Field label={t('Melk')}>
              <ChipSelect options={MILK_ANIMALS} value={f.milkAnimal} onChange={(v) => set('milkAnimal', v)} />
            </Field>
            <Field label={t('Soort kaas')}>
              <ChipSelect options={STYLES} value={f.style} onChange={(v) => set('style', v)} />
            </Field>
            <Field label={t('Korst')}>
              <ChipSelect options={RINDS} value={f.rind} onChange={(v) => set('rind', v)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Chip selected={f.raw} onClick={() => set('raw', !f.raw)}>
                {t('Rauwe melk')}
              </Chip>
              <Chip selected={f.pdo} onClick={() => set('pdo', !f.pdo)}>
                {t('Beschermde naam (BOB/AOP)')}
              </Chip>
              <Chip selected={f.isGouda} onClick={() => set('isGouda', !f.isGouda)}>
                {t('Goudse kaas')}
              </Chip>
            </div>
          </>
        )}

        <Field label={t('Bron of toelichting (mag leeg)')}>
          <Textarea value={f.note} onChange={(e) => set('note', e.target.value)} maxLength={500} />
        </Field>

        {error && <p className="text-[15px] font-medium text-wax">{error}</p>}
        <p className="text-[13px] text-muted">{t('Na nakijken openbaar (CC0). Zet er geen persoonlijke gegevens in.')}</p>
      </form>
      <datalist id="landen">
        {countries.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="makers">
        {MAKERS.map((m) => (
          <option key={m.id} value={m.name} />
        ))}
      </datalist>
    </Page>
  );
}
