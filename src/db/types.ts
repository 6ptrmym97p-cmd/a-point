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
export type Style = 'hard' | 'halfhard' | 'witte-korst' | 'gewassen-korst' | 'blauw' | 'vers';
export type AgeUnit = 'dagen' | 'weken' | 'maanden' | 'jaren';

export interface StatedAge {
  value: number;
  unit: AgeUnit;
}

export interface Cheese extends Base {
  name: string;
  catalogId?: string;
  maker?: string;
  affineur?: string;
  country?: string;
  region?: string;
  milkAnimal?: MilkAnimal;
  milkTreatment?: MilkTreatment;
  style?: Style;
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
  pdo?: boolean;
  isGouda?: boolean;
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
