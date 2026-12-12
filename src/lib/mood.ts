import type { MilkAnimal, Rind, Style } from '../db/types';
import { t } from '../i18n';
import { MILK_ANIMALS, RINDS, STYLES, TAG_GROUPS } from './labels';
import { compareNl } from './format';

/** Een kaas om uit te kiezen: uit de catalogus, eventueel aangevuld met wat je er zelf van vond. */
export interface MoodItem {
  key: string;
  name: string;
  href: string;
  country?: string;
  region?: string;
  milkAnimal?: MilkAnimal;
  style?: Style;
  rind?: Rind;
  pdo?: boolean;
  catalogId?: string;
  onBoard?: boolean;
  rating?: number;
  tags?: string[];
}

export interface MoodOption {
  value: string;
  label: string;
  count: number;
}

/** Per stap: het antwoord, of null voor "maakt niet uit". */
export type Answers = Record<string, string | null>;

interface Step {
  id: string;
  question: string;
  /** Waarden van een kaas voor deze stap; leeg betekent onbekend. */
  values: (item: MoodItem) => string[];
  labels?: { value: string; label: string }[];
  /** Zonder vaste labels: hoe een waarde getoond wordt (landen vertaald, streken niet). */
  labelOf?: (value: string) => string;
  /** Alleen vragen als eerdere antwoorden dat zinnig maken. */
  when?: (answers: Answers) => boolean;
  /** Hoogstens zoveel opties, de grootste eerst (voor lange lijsten zoals landen). */
  max?: number;
}

/** Hoe stevig, voor de eerste vraag; de soorten die je niet aan hun stevigheid herkent, vallen onder 'iets anders'. */
const FIRMNESS: Record<Style, string> = {
  hard: 'hard',
  halfhard: 'halfhard',
  zacht: 'zacht',
  vers: 'zacht',
  blauw: 'blauw',
  'pasta-filata': 'anders',
  pekel: 'anders',
  wei: 'anders',
  smelt: 'anders',
};

export const STEPS: Step[] = [
  {
    id: 'stevig',
    get question() { return t('Hard of zacht?'); },
    values: (i) => (i.style ? [FIRMNESS[i.style]] : []),
    labels: [
      { value: 'hard', get label() { return t('Hard'); } },
      { value: 'halfhard', get label() { return t('Halfhard'); } },
      { value: 'zacht', get label() { return t('Zacht'); } },
      { value: 'blauw', get label() { return t('Blauw'); } },
      { value: 'anders', get label() { return t('Iets anders'); } },
    ],
  },
  {
    id: 'korst',
    get question() { return t('Wat voor zachte kaas?'); },
    when: (a) => a.stevig === 'zacht',
    // Verse kaas heeft geen korst; de andere zachte kazen naar hun korst.
    values: (i) => (i.style === 'vers' ? ['vers'] : i.style === 'zacht' && i.rind && i.rind !== 'geen' && i.rind !== 'coating' ? [i.rind] : []),
    labels: [
      { value: 'vers', get label() { return t('Vers'); } },
      ...RINDS.filter((r) => r.value === 'witte-schimmel' || r.value === 'gewassen' || r.value === 'natuurlijk'),
    ],
  },
  {
    id: 'soort',
    get question() { return t('Wat voor kaas?'); },
    when: (a) => a.stevig === 'anders',
    values: (i) => (i.style && FIRMNESS[i.style] === 'anders' ? [i.style] : []),
    labels: STYLES.filter((s) => FIRMNESS[s.value] === 'anders'),
  },
  {
    id: 'dier',
    get question() { return t('Van welk dier?'); },
    values: (i) => (i.milkAnimal ? [i.milkAnimal] : []),
    labels: MILK_ANIMALS,
  },
  {
    id: 'smaak',
    get question() { return t('Welke smaak?'); },
    values: (i) => TAG_GROUPS.filter((g) => g.tags.some((tag) => i.tags?.includes(tag))).map((g) => g.name),
    labels: TAG_GROUPS.map((g) => ({ value: g.name, get label() { return t(g.name); } })),
  },
  {
    id: 'land',
    get question() { return t('Uit welk land?'); },
    values: (i) => (i.country ? [i.country] : []),
    labelOf: (v) => t(v),
    max: 12,
  },
  {
    id: 'regio',
    get question() { return t('Welke streek?'); },
    values: (i) => (i.region ? [i.region] : []),
    max: 12,
  },
  {
    id: 'bekend',
    get question() { return t('Iets nieuws of een oude bekende?'); },
    values: (i) => [i.onBoard ? 'bekend' : 'nieuw'],
    labels: [
      { value: 'nieuw', get label() { return t('Iets nieuws'); } },
      { value: 'bekend', get label() { return t('Al eens gehad'); } },
    ],
  },
  {
    id: 'aop',
    get question() { return t('Beschermde herkomst (AOP)?'); },
    values: (i) => (i.pdo === undefined ? [] : [i.pdo ? 'ja' : 'nee']),
    labels: [
      { value: 'ja', get label() { return t('Ja, AOP'); } },
      { value: 'nee', get label() { return t('Maakt me niet uit'); } },
    ],
  },
];

export function filterItems(items: MoodItem[], answers: Answers): MoodItem[] {
  return items.filter((item) =>
    STEPS.every((s) => {
      const a = answers[s.id];
      return a == null || s.values(item).includes(a);
    }),
  );
}

export function optionsFor(step: Step, items: MoodItem[]): MoodOption[] {
  const counts = new Map<string, number>();
  for (const item of items) for (const v of new Set(step.values(item))) counts.set(v, (counts.get(v) ?? 0) + 1);
  const options = step.labels
    ? step.labels.filter((l) => counts.has(l.value)).map((l) => ({ ...l, count: counts.get(l.value)! }))
    : [...counts.entries()].sort((a, b) => b[1] - a[1] || compareNl(a[0], b[0])).map(([value, count]) => ({ value, label: step.labelOf?.(value) ?? value, count }));
  return step.max ? options.slice(0, step.max) : options;
}

/**
 * De volgende vraag die nog iets oplevert: een stap die nog niet beantwoord is, nu van toepassing is
 * en minstens twee keuzes heeft. Geeft undefined als er niets meer te kiezen valt.
 */
export function nextStep(items: MoodItem[], answers: Answers): { step: Step; options: MoodOption[] } | undefined {
  const left = filterItems(items, answers);
  for (const step of STEPS) {
    if (step.id in answers || (step.when && !step.when(answers))) continue;
    const options = optionsFor(step, left);
    if (options.length >= 2) return { step, options };
  }
  return undefined;
}

export function answerLabel(stepId: string, value: string): string {
  const step = STEPS.find((s) => s.id === stepId);
  return step?.labels?.find((l) => l.value === value)?.label ?? step?.labelOf?.(value) ?? value;
}
