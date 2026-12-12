import type { MilkAnimal, MilkTreatment, Rind, Style } from '../db/types';
import { t } from '../i18n';

// De waarden zijn Nederlands en worden zo bewaard; het label vertaalt pas bij het tonen (een getter, zie ../i18n).

/** Eerst van vers naar hard, dan de soorten die je aan iets anders herkent dan hun stevigheid. */
export const STYLES: { value: Style; label: string }[] = [
  { value: 'vers', get label() { return t('Vers'); } },
  { value: 'zacht', get label() { return t('Zacht'); } },
  { value: 'halfhard', get label() { return t('Halfhard'); } },
  { value: 'hard', get label() { return t('Hard'); } },
  { value: 'blauw', get label() { return t('Blauw'); } },
  { value: 'pasta-filata', get label() { return t('Pasta filata'); } },
  { value: 'pekel', get label() { return t('Pekelkaas'); } },
  { value: 'wei', get label() { return t('Weikaas'); } },
  { value: 'smelt', get label() { return t('Smelt- en smeerkaas'); } },
];

export const RINDS: { value: Rind; label: string }[] = [
  { value: 'witte-schimmel', get label() { return t('Witte schimmelkorst'); } },
  { value: 'gewassen', get label() { return t('Gewassen korst'); } },
  { value: 'natuurlijk', get label() { return t('Natuurlijke korst'); } },
  { value: 'coating', get label() { return t('Coating of was'); } },
  { value: 'geen', get label() { return t('Zonder korst'); } },
];

export const MILK_ANIMALS: { value: MilkAnimal; label: string }[] = [
  { value: 'koe', get label() { return t('Koe'); } },
  { value: 'geit', get label() { return t('Geit'); } },
  { value: 'schaap', get label() { return t('Schaap'); } },
  { value: 'buffel', get label() { return t('Buffel'); } },
  { value: 'gemengd', get label() { return t('Gemengd'); } },
];

export const MILK_TREATMENTS: { value: MilkTreatment; label: string }[] = [
  { value: 'rauw', get label() { return t('Rauwe melk'); } },
  { value: 'gepasteuriseerd', get label() { return t('Gepasteuriseerd'); } },
];

export const styleLabel = (s?: Style) => STYLES.find((x) => x.value === s)?.label;
export const rindLabel = (r?: Rind) => RINDS.find((x) => x.value === r)?.label;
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

/** Een smaaknoot, textuur, combinatie of profielwoord in de gekozen taal (bewaard wordt het Nederlandse woord). */
export const word = (w: string) => t(w);
