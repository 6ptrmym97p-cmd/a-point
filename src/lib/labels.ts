import type { MilkAnimal, MilkTreatment, Style } from '../db/types';

export const STYLES: { value: Style; label: string }[] = [
  { value: 'hard', label: 'Hard' },
  { value: 'halfhard', label: 'Halfhard' },
  { value: 'witte-korst', label: 'Witte korst' },
  { value: 'gewassen-korst', label: 'Gewassen korst' },
  { value: 'blauw', label: 'Blauw' },
  { value: 'vers', label: 'Vers' },
];

export const MILK_ANIMALS: { value: MilkAnimal; label: string }[] = [
  { value: 'koe', label: 'Koe' },
  { value: 'geit', label: 'Geit' },
  { value: 'schaap', label: 'Schaap' },
  { value: 'buffel', label: 'Buffel' },
  { value: 'gemengd', label: 'Gemengd' },
];

export const MILK_TREATMENTS: { value: MilkTreatment; label: string }[] = [
  { value: 'rauw', label: 'Rauwe melk' },
  { value: 'gepasteuriseerd', label: 'Gepasteuriseerd' },
];

export const styleLabel = (s?: Style) => STYLES.find((x) => x.value === s)?.label;
export const milkLabel = (m?: MilkAnimal) => MILK_ANIMALS.find((x) => x.value === m)?.label;
export const treatmentLabel = (t?: MilkTreatment) => MILK_TREATMENTS.find((x) => x.value === t)?.label;

/** Smaaknoten in groepen, zoals Vivino's flavour clusters. */
export const TAG_GROUPS: { name: string; tags: string[] }[] = [
  { name: 'Melkachtig', tags: ['romig', 'boterig', 'melkig', 'fris', 'yoghurt'] },
  { name: 'Nootachtig', tags: ['nootachtig', 'hazelnoot', 'karamel', 'brioche'] },
  { name: 'Fruitig', tags: ['fruitig', 'citrus', 'ananas', 'appel'] },
  { name: 'Aards & stal', tags: ['stalletje', 'aards', 'paddenstoel', 'hooi', 'grassig'] },
  { name: 'Pittig', tags: ['pittig', 'peperig', 'kruidig', 'ammoniak'] },
  { name: 'Hartig', tags: ['zoutig', 'umami', 'bouillon', 'kristallen', 'spekkig'] },
];

export const TEXTURES = ['smeuïg', 'zacht', 'soepel', 'stevig', 'brokkelig', 'droog'];

export const PAIRINGS = [
  'rode wijn',
  'witte wijn',
  'port',
  'bier',
  'cider',
  'brood',
  'notenbrood',
  'crackers',
  'stroop',
  'honing',
  'vijgen',
  'peer',
  'noten',
  'chutney',
];

export const PROFILE_AXES = [
  { key: 'intensity', left: 'Mild', right: 'Pittig' },
  { key: 'salt', left: 'Zoetig', right: 'Zoutig' },
  { key: 'maturity', left: 'Fris', right: 'Rijp' },
  { key: 'body', left: 'Licht', right: 'Vol' },
] as const;
