/** Hoe zeker en bekend een catalogus-kaas is: 0 handmatig of eigen, 1 Wikidata, 2 uit een Wikipedia-lijst. */
export function catalogRank(id?: string): number {
  return id?.startsWith('wp-') ? 2 : id?.startsWith('wd-') ? 1 : 0;
}
