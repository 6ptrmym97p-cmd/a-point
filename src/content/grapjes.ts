/**
 * CHEESY GRAPJES
 *
 * Hier staan alle grapjes van de app, per plek. De app kiest er elke keer willekeurig één uit.
 * Je hoeft niets anders aan te passen dan dit bestand: grapjes toevoegen, veranderen of weghalen kan gewoon hier.
 *
 * Zo werkt het:
 * - Elk grapje staat tussen { } met `nl` (Nederlands, verplicht) en eventueel `en` (Engels).
 * - Zonder `en` verschijnt het grapje alleen als de app in het Nederlands staat. Een woordgrap die in het Engels niet werkt,
 *   laat je dus gewoon zonder `en`.
 * - Houd het kort: hooguit 120 tekens, één zin of twee.
 * - Gebruik ’ (krul) of " voor aanhalingstekens in de tekst, of zet de hele tekst tussen dubbele aanhalingstekens.
 * - Geen links, geen HTML, geen namen van echte mensen.
 * - Elke plek heeft minstens één Nederlands grapje nodig.
 * - Een test controleert deze regels (`npm test`); bij een pull request draait die vanzelf.
 *
 * Een nieuwe plek in de app? Die moet ook in de code worden ingebouwd: vraag dat aan wie de app onderhoudt.
 */
export interface Grapje {
  nl: string;
  en?: string;
}

export const GRAPJES = {
  /** Kaaspagina, net nadat je een nieuwe proefnotitie hebt opgeslagen. */
  opgeslagen: [
    { nl: 'Opgeslagen. Dat was een gouda keuze.', en: 'Saved. That was a gouda choice.' },
    { nl: 'Genoteerd. Brie-ljant geproefd!', en: 'Noted. Brie-lliant tasting!' },
    { nl: 'Weer een kaas wijzer.', en: 'One cheese wiser.' },
  ],

  /** Mijn kazen, als je nog niets hebt geproefd. */
  legePlank: [
    { nl: 'Tijd om de kaas aan het rollen te brengen.', en: 'Time to get the cheese rolling.' },
    { nl: 'Elke kenner begon ooit met één plakje.', en: 'Every expert started with a single slice.' },
    { nl: 'Just brie yourself.', en: 'Just brie yourself.' },
  ],

  /** Verlanglijst, als die nog leeg is. */
  legeVerlanglijst: [
    { nl: 'Wie niet wenst, die niet proeft.' },
    { nl: 'Droom maar weg: jong, belegen of extra oud.', en: 'Go on, dream: young, aged or extra mature.' },
  ],

  /** Ontdekken en Kaasstress, als er geen kaas past bij wat je zoekt. */
  nietsGevonden: [
    { nl: 'Deze zoektocht heeft meer gaten dan een Emmentaler.', en: 'This search has more holes than an Emmental.' },
    { nl: 'Hier valt geen kaas van te maken.' },
    { nl: 'Misschien ligt hij nog te rijpen.', en: 'Maybe it’s still ripening.' },
  ],

  /** Het foutscherm, als er iets misgaat in de app. */
  foutscherm: [
    { nl: 'Dat is een gat in de kaas.', en: 'Well, that’s a hole in the cheese.' },
    { nl: 'Er is iets uit de vorm gelopen.', en: 'Something got a bit runny.' },
    { nl: 'What the fondue?!', en: 'What the fondue?!' },
  ],
} satisfies Record<string, Grapje[]>;

export type Plek = keyof typeof GRAPJES;
