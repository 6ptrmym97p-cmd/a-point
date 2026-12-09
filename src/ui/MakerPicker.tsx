import { CircleCheck, Send } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import type { Maker } from '../db/types';
import { loadCatalog } from '../lib/catalog';
import { communityEnabled, submitContribution } from '../lib/community';
import { cleanData } from '../lib/community/merge';
import { normalize } from '../lib/format';
import { findMaker, makerPlace, MAKERS } from '../lib/makers';
import { Button, Field, Input, Textarea } from './controls';

/**
 * Een kaasmaker of affineur kiezen uit de lijst. Zelf een maker toevoegen kan niet: staat hij er niet tussen,
 * dan stel je hem voor. Een beheerder kijkt het voorstel na (en krijgt er een mail van); daarna staat hij voor
 * iedereen in de lijst. Tot die tijd blijft het huis van je kaas leeg.
 *
 * `value` is de ingetypte tekst; alleen een naam uit de lijst telt (findMaker). `legacy` is een oude,
 * vrij ingetypte naam die blijft staan zolang je hem niet verandert.
 */
export function MakerPicker({
  label,
  value,
  onChange,
  placeholder,
  legacy,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  legacy?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [, setLoaded] = useState(0);
  const [proposing, setProposing] = useState(false);
  const [proposed, setProposed] = useState<string>();

  // De gedeelde catalogus vult de makerslijst aan; laad hem zodat goedgekeurde voorstellen erbij staan.
  useEffect(() => {
    loadCatalog().then(() => setLoaded((n) => n + 1));
  }, []);

  const typed = value.trim();
  const known = findMaker(typed);
  const keptLegacy = !!legacy && typed === legacy.trim() && !known;
  const matches = useMemo(() => (typed.length >= 2 && !known ? searchMakers(typed) : []), [typed, known]);

  return (
    <div>
      <Field label={label}>
        <Input
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setProposing(false);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          autoCapitalize="words"
          autoComplete="off"
          aria-describedby={open && matches.length > 0 ? `${id}-lijst` : undefined}
        />
      </Field>
      {open && matches.length > 0 && (
        <ul id={`${id}-lijst`} aria-label="Kaasmakers uit de lijst" className="mt-1 overflow-hidden rounded-xl border border-line bg-white">
          {matches.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className="flex w-full flex-col items-start px-4 py-2.5 text-left hover:bg-cream active:bg-paper"
                onClick={() => {
                  onChange(m.name);
                  setOpen(false);
                }}
              >
                <span className="text-[15px] font-medium text-crust">{m.name}</span>
                {makerPlace(m) && <span className="text-[13px] text-muted">{makerPlace(m)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {known && (
        <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-muted">
          <CircleCheck size={14} className="shrink-0 text-herb" />
          {known.name}
          {makerPlace(known) && `, ${makerPlace(known)}`}
        </p>
      )}
      {keptLegacy && <p className="mt-1.5 text-[13px] text-muted">Zelf ingevuld, nog niet uit de lijst gekozen.</p>}
      {typed && !known && !keptLegacy && (
        <div className="mt-2">
          {proposed === typed ? (
            <p className="rounded-xl bg-herb/10 px-3 py-2.5 text-[14px] text-crust">
              Bedankt! Je voorstel ligt bij de beheerder. Na goedkeuring kies je “{typed}” hier uit de lijst; tot die tijd blijft het leeg.
            </p>
          ) : proposing ? (
            <ProposeMaker
              name={typed}
              onCancel={() => setProposing(false)}
              onDone={() => {
                setProposed(typed);
                setProposing(false);
              }}
            />
          ) : (
            <div className="rounded-xl bg-paper px-3 py-2.5 text-[14px] text-muted">
              <p>
                “{typed}” staat niet in de lijst. Kies een maker uit de lijst
                {communityEnabled ? ', of stel deze voor. Een beheerder kijkt het na.' : '; anders blijft het leeg.'}
              </p>
              {communityEnabled && (
                <Button variant="secondary" size="sm" className="mt-2" onClick={() => setProposing(true)}>
                  <Send size={16} /> Stel “{typed.length > 28 ? `${typed.slice(0, 27)}…` : typed}” voor
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function searchMakers(q: string): Maker[] {
  const n = normalize(q);
  const hits: { m: Maker; score: number }[] = [];
  for (const m of MAKERS) {
    const name = normalize(m.name);
    const where = normalize(makerPlace(m));
    const score = name.startsWith(n) ? 0 : name.includes(n) ? 1 : where.includes(n) ? 2 : -1;
    if (score >= 0) hits.push({ m, score });
  }
  return hits
    .sort((a, b) => a.score - b.score || a.m.name.localeCompare(b.m.name, 'nl'))
    .slice(0, 6)
    .map((h) => h.m);
}

/** Klein formulier om een nieuwe kaasmaker voor te stellen, zonder je proefnotitie te verlaten. */
function ProposeMaker({ name: initial, onCancel, onDone }: { name: string; onCancel: () => void; onDone: () => void }) {
  const [name, setName] = useState(initial);
  const [place, setPlace] = useState('');
  const [country, setCountry] = useState('');
  const [web, setWeb] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function send() {
    setError(undefined);
    if (name.trim().length < 2) return setError('Vul de naam van de maker in.');
    if (web.trim() && !/^https?:\/\/\S+$/.test(web.trim())) return setError('Een website begint met https://');
    const dupe = findMaker(name);
    if (dupe) return setError(`“${dupe.name}” staat al in de lijst: kies die.`);
    setBusy(true);
    try {
      await submitContribution(
        { kind: 'maker', data: cleanData('maker', { name, place, country, web }, false), note: note.trim() || undefined },
        name.trim(),
      );
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Geen <form>: dit staat vaak al in een formulier (kaas bewerken).
  return (
    // Wit met een rand: de invoervelden zelf zijn al papierkleurig.
    <div className="space-y-3 rounded-card border border-line bg-white p-4">
      <div className="font-medium text-crust">Nieuwe kaasmaker voorstellen</div>
      <Field label="Naam">
        <Input value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="words" maxLength={80} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Plaats">
          <Input value={place} onChange={(e) => setPlace(e.target.value)} autoCapitalize="words" maxLength={120} />
        </Field>
        <Field label="Land">
          <Input value={country} onChange={(e) => setCountry(e.target.value)} autoCapitalize="words" maxLength={120} />
        </Field>
      </div>
      <Field label="Website (optioneel)">
        <Input value={web} onChange={(e) => setWeb(e.target.value)} type="url" inputMode="url" placeholder="https://" maxLength={120} />
      </Field>
      <Field label="Toelichting voor de beheerder (optioneel)">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="bv. waar je de kaas kocht" />
      </Field>
      {error && <p className="text-[15px] font-medium text-wax">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="md" disabled={busy} onClick={send}>
          {busy ? 'Versturen…' : 'Voorstel versturen'}
        </Button>
        <Button variant="ghost" size="md" onClick={onCancel}>
          Annuleren
        </Button>
      </div>
    </div>
  );
}
