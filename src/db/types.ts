export type Id = string;
/** Lokale datum als 'YYYY-MM-DD'. */
export type DateStr = string;

/** Elke synchroniseerbare rij heeft een UUID, tijdstempels en een zachte verwijdering. */
export interface Base {
  id: Id;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export type MilkAnimal = 'koe' | 'geit' | 'schaap' | 'buffel' | 'gemengd';
export type MilkTreatment = 'rauw' | 'gepasteuriseerd';
/** Soort kaas: hoe stevig, of een bijzondere soort (blauw, pasta filata, pekel, wei, smeerkaas). */
export type Style = 'vers' | 'zacht' | 'halfhard' | 'hard' | 'blauw' | 'pasta-filata' | 'pekel' | 'wei' | 'smelt';
/** Tot versie 0.15 waren de zachte kazen naar hun korst ingedeeld; zie normalizeKind in src/lib/kind.ts. */
export type LegacyStyle = 'witte-korst' | 'gewassen-korst';
export type Rind = 'witte-schimmel' | 'gewassen' | 'natuurlijk' | 'coating' | 'geen';
export type AgeUnit = 'dagen' | 'weken' | 'maanden' | 'jaren';

export interface StatedAge {
  value: number;
  unit: AgeUnit;
}

export interface Cheese extends Base {
  name: string;
  catalogId?: string;
  maker?: string;
  /** Bekende maker uit de makerslijst; `maker` blijft de naam zoals je die ziet. */
  makerId?: string;
  affineur?: string;
  country?: string;
  region?: string;
  milkAnimal?: MilkAnimal;
  milkTreatment?: MilkTreatment;
  style?: Style;
  rind?: Rind;
  pdo?: boolean;
  /** Goudse kaas / boerenkaas: toon de Nederlandse rijpingsklasse. */
  isGouda?: boolean;
  notes?: string;
}

export interface Purchase extends Base {
  cheeseId: Id;
  date: DateStr;
  shopId?: Id;
  pricePerKg?: number;
  /** Wat je in totaal voor dit stuk betaalde. */
  pricePaid?: number;
  statedAge?: StatedAge;
  productionDate?: DateStr;
  milkPeriod?: string;
  kaasmerkCode?: string;
  notes?: string;
}

export interface TasteProfile {
  intensity?: number;
  salt?: number;
  maturity?: number;
  body?: number;
}

export interface Tasting extends Base {
  cheeseId: Id;
  purchaseId?: Id;
  date: DateStr;
  rating: number;
  profile?: TasteProfile;
  tags: string[];
  texture?: string;
  notes?: string;
  company?: string;
  pairing: string[];
  /** Wat je erbij dronk, in eigen woorden (bv. 'Chablis 2022'). */
  drink?: string;
  /** Gedeeld als recensie met iedereen (src/lib/social). Met wie en waar gekocht blijven altijd privé. */
  shared?: boolean;
}

export interface Shop extends Base {
  name: string;
  place?: string;
  note?: string;
  /** Een kaasboer die je lekker of leuk vindt. */
  favorite?: boolean;
}

export interface WishItem extends Base {
  name: string;
  catalogId?: string;
  maker?: string;
  tippedBy?: string;
  note?: string;
  rating?: number;
  done?: boolean;
}

export interface CatalogEntry {
  id: string;
  name: string;
  country?: string;
  region?: string;
  milkAnimal?: MilkAnimal;
  style?: Style;
  rind?: Rind;
  pdo?: boolean;
  /** Beschermde geografische aanduiding (BGA, IGP): losser dan een BOB. */
  pgi?: boolean;
  /** Dossiernummer in eAmbrosia, het EU-register van beschermde benamingen (zie src/lib/catalogOverlay.ts). */
  gi?: string;
  isGouda?: boolean;
  /** De kaas van één maker (zoals een wijn van één domaine); zonder maker is het een soort, zoals Comté. */
  makerId?: string;
  /** Bij de kaas van een maker: de soort waar hij een versie van is (catalogus-id). */
  soort?: string;
  /** Van rauwe melk, als de bron dat zegt. */
  raw?: boolean;
  /** Uit de gedeelde catalogus: nieuw van gebruikers, of door gebruikers aangevuld (src/lib/community). */
  community?: 'nieuw' | 'aangevuld';
}

export type MakerKind = 'boerderij' | 'kaasmakerij' | 'affineur' | 'zuivelbedrijf';

/** Het huis achter een kaas: boerderij, kaasmakerij of affineur. */
export interface Maker {
  id: string;
  name: string;
  kind?: MakerKind;
  place?: string;
  /** Provincie, county of streek. */
  region?: string;
  country?: string;
  web?: string;
  /** Waar de gegevens vandaan komen. */
  bron?: string;
  /** OpenStreetMap-object, bv. 'node/123'. */
  osm?: string;
  src?: 'handmatig' | 'osm' | 'cokz' | 'traces' | 'wikipedia' | 'wikidata' | 'gemeenschap';
  /** Erkenningsnummer als zuivelbedrijf: in Nederland van het COKZ, elders in de EU van de eigen keuringsdienst. */
  erk?: string;
  /** Door gebruikers aangevuld via de gedeelde catalogus. */
  aangevuld?: boolean;
  /** Kazen uit de catalogus die deze maker maakt maar daar zonder maker in staan. */
  cat?: string[];
}

export interface UserCatalogEntry extends Base, Omit<CatalogEntry, 'id'> {}

export type PhotoKind = 'kaas' | 'etiket' | 'korst';

export interface Photo extends Base {
  ownerType: 'cheese' | 'purchase';
  ownerId: Id;
  kind: PhotoKind;
  blob: Blob;
  width: number;
  height: number;
}

export interface Setting {
  key: string;
  value: unknown;
}
