import type { MilkAnimal, Style } from '../db/types';
import { MILK_ANIMALS, STYLES, TAG_GROUPS } from './labels';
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
  /** Alleen vragen als eerdere antwoorden dat zinnig maken. */
  when?: (answers: Answers) => boolean;
  /** Hoogstens zoveel opties, de grootste eerst (voor lange lijsten zoals landen). */
  max?: number;
}

const FIRMNESS: Record<string, string> = {
  hard: 'hard',
  halfhard: 'halfhard',
  'witte-korst': 'zacht',
  'gewassen-korst': 'zacht',
  vers: 'zacht',
  blauw: 'blauw',
};

export const STEPS: Step[] = [
  {
    id: 'stevig',
    question: 'Hard of zacht?',
    values: (i) => (i.style ? [FIRMNESS[i.style]] : []),
    labels: [
      { value: 'hard', label: 'Hard' },
      { value: 'halfhard', label: 'Halfhard' },
      { value: 'zacht', label: 'Zacht' },
      { value: 'blauw', label: 'Blauw' },
    ],
  },
  {
    id: 'korst',
    question: 'Wat voor zachte kaas?',
    when: (a) => a.stevig === 'zacht',
    values: (i) => (i.style ? [i.style] : []),
    labels: STYLES.filter((s) => FIRMNESS[s.value] === 'zacht'),
  },
  {
    id: 'dier',
    question: 'Van welk dier?',
    values: (i) => (i.milkAnimal ? [i.milkAnimal] : []),
    labels: MILK_ANIMALS,
  },
  {
    id: 'smaak',
    question: 'Welke smaak? (uit je eigen proefnotities)',
    values: (i) => TAG_GROUPS.filter((g) => g.tags.some((t) => i.tags?.includes(t))).map((g) => g.name),
    labels: TAG_GROUPS.map((g) => ({ value: g.name, label: g.name })),
  },
  {
    id: 'land',
    question: 'Uit welk land?',
    values: (i) => (i.country ? [i.country] : []),
    max: 12,
  },
  {
    id: 'regio',
    question: 'Welke streek?',
    values: (i) => (i.region ? [i.region] : []),
    max: 12,
  },
  {
    id: 'bekend',
    question: 'Iets nieuws of een oude bekende?',
    values: (i) => [i.onBoard ? 'bekend' : 'nieuw'],
    labels: [
      { value: 'nieuw', label: 'Iets nieuws' },
      { value: 'bekend', label: 'Al eens gehad' },
    ],
  },
  {
    id: 'aop',
    question: 'Beschermde herkomst (AOP)?',
    values: (i) => (i.pdo === undefined ? [] : [i.pdo ? 'ja' : 'nee']),
    labels: [
      { value: 'ja', label: 'Ja, AOP' },
      { value: 'nee', label: 'Maakt me niet uit' },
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
    : [...counts.entries()].sort((a, b) => b[1] - a[1] || compareNl(a[0], b[0])).map(([value, count]) => ({ value, label: value, count }));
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
  return STEPS.find((s) => s.id === stepId)?.labels?.find((l) => l.value === value)?.label ?? value;
}
