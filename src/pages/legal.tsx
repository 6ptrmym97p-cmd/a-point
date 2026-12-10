import type { ReactNode } from 'react';
import { lang } from '../i18n';
import { communityEnabled } from '../lib/community';
import { monitoringEnabled } from '../lib/monitoring';
import { socialEnabled } from '../lib/social';
import { Section } from '../ui/layout';

/**
 * De lange teksten van Bronnen, Privacy en Spelregels, per taal uitgeschreven: met links in de zinnen werkt dat beter dan
 * losse stukjes vertalen. Houd beide talen inhoudelijk gelijk.
 */
const CONTACT = import.meta.env.VITE_CONTACT_URL;

/** Onderaan Privacy en Spelregels. */
export function Updated() {
  return <p className="mt-10 text-center text-sm text-muted">{lang === 'en' ? 'Last updated: 10 December 2026' : 'Laatst bijgewerkt: 10 december 2026'}</p>;
}

/** De contactregel op de pagina Over, als er een contactadres is ingesteld. */
export function ContactLine({ before, label }: { before: string; label: string }) {
  if (!CONTACT) return null;
  return (
    <p className="mt-3 text-[15px] text-ink">
      {before} <Ext href={CONTACT}>{label}</Ext>.
    </p>
  );
}

export function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="font-medium text-crust underline decoration-line underline-offset-2 hover:decoration-crust">
      {children}
    </a>
  );
}

function Prose({ children }: { children: ReactNode }) {
  return <div className="space-y-3 text-[15px] leading-relaxed text-ink [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">{children}</div>;
}

function Block({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <Section title={title}>
      <Prose>{children}</Prose>
    </Section>
  );
}

const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
const BYSA = 'https://creativecommons.org/licenses/by-sa/4.0/';
const TRACES = 'https://webgate.ec.europa.eu/tracesnt/directory/publication/establishment/index';

function SourcesNl() {
  return (
    <>
      <Block title="De catalogus">
        <p>Samengesteld uit open bronnen. Bij elke kaas en maker staat de bron.</p>
        <ul>
          <li>
            <Ext href="https://www.wikidata.org">Wikidata</Ext>: kazen, kenmerken en makers (<Ext href={CC0}>CC0</Ext>).
          </li>
          <li>
            <Ext href="https://www.wikipedia.org">Wikipedia</Ext>: lijsten van kazen en de inleiding bij een kaas (<Ext href={BYSA}>CC BY-SA 4.0</Ext>); bij
            elke kaas staat het artikel of de lijst.
          </li>
          <li>
            <Ext href="https://www.openstreetmap.org/copyright">OpenStreetMap</Ext>: kaasboerderijen en kaasmakerijen. © OpenStreetMap-bijdragers,{' '}
            <Ext href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</Ext>; de makerslijst valt daardoor ook onder de ODbL.
          </li>
          <li>
            <Ext href="https://cokz.nl/zuivel/register/">COKZ</Ext>: erkende zuivelbedrijven in Nederland. Alleen naam en woonplaats.
          </li>
          <li>
            <Ext href={TRACES}>TRACES</Ext> (Europese Commissie): erkende zuivelbedrijven in de rest van de EU, de EER en Zwitserland, en daarbuiten bij
            bedrijven die zuivel naar de EU mogen leveren (zoals in het Verenigd Koninkrijk, de Verenigde Staten en Canada). Alleen naam, woonplaats, regio
            en erkenningsnummer.
          </li>
          <li>
            <Ext href="https://webgate.ec.europa.eu/eambrosia-api/">eAmbrosia</Ext> (Europese Commissie): het register van beschermde benamingen (BOB/AOP en
            BGA/IGP). Hergebruik met bronvermelding (besluit 2011/833/EU).
          </li>
          <li>Plaats en provincie van sommige makers: Kadaster, via de PDOK Locatieserver.</li>
          <li>Met de hand toegevoegde Nederlandse makers, met de bron bij elke maker.</li>
          <li>Aanvullingen van gebruikers (CC0).</li>
          {socialEnabled && <li>Recensies: van de proevers die ze schreven.</li>}
        </ul>
      </Block>
      <Block title="Foto's">
        <p>
          Catalogusfoto's komen van <Ext href="https://commons.wikimedia.org">Wikimedia Commons</Ext>, met de maker en de licentie bij elke foto. Je eigen
          foto's blijven van jou{socialEnabled ? ' en staan privé in je account' : ' en staan alleen op je toestel'}.
        </p>
      </Block>
      <Block title="Lettertype, pictogrammen en software">
        <ul>
          <li>
            Lettertype <Ext href="https://github.com/schibsted/schibsted-grotesk">Schibsted Grotesk</Ext>, SIL Open Font License 1.1.
          </li>
          <li>
            Pictogrammen van <Ext href="https://lucide.dev">Lucide</Ext>, ISC-licentie.
          </li>
          <li>React, React Router, Workbox en Tailwind CSS (MIT), Dexie (Apache 2.0){monitoringEnabled ? ', Sentry SDK (MIT)' : ''}.</li>
        </ul>
      </Block>
      <Block title="De app zelf">
        <p>Code, vormgeving en teksten: © 2026 à point, alle rechten voorbehouden. De gegevens hierboven houden hun eigen licentie.</p>
      </Block>
    </>
  );
}

function SourcesEn() {
  return (
    <>
      <Block title="The catalogue">
        <p>Compiled from open sources. Every cheese and maker shows where its data comes from.</p>
        <ul>
          <li>
            <Ext href="https://www.wikidata.org">Wikidata</Ext>: cheeses, characteristics and makers (<Ext href={CC0}>CC0</Ext>).
          </li>
          <li>
            <Ext href="https://www.wikipedia.org">Wikipedia</Ext>: lists of cheeses and the introduction to a cheese (<Ext href={BYSA}>CC BY-SA 4.0</Ext>);
            every cheese links to its article or list.
          </li>
          <li>
            <Ext href="https://www.openstreetmap.org/copyright">OpenStreetMap</Ext>: farmhouse and artisan cheesemakers. © OpenStreetMap contributors,{' '}
            <Ext href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</Ext>; the list of makers is therefore also under the ODbL.
          </li>
          <li>
            <Ext href="https://cokz.nl/zuivel/register/">COKZ</Ext>: approved dairy establishments in the Netherlands. Name and town only.
          </li>
          <li>
            <Ext href={TRACES}>TRACES</Ext> (European Commission): approved dairy establishments in the rest of the EU, the EEA and Switzerland, and
            beyond in establishments allowed to export dairy to the EU (such as in the United Kingdom, the United States and Canada). Name, town, region and
            approval number only.
          </li>
          <li>
            <Ext href="https://webgate.ec.europa.eu/eambrosia-api/">eAmbrosia</Ext> (European Commission): the register of protected names (PDO and PGI).
            Reuse with attribution (Decision 2011/833/EU).
          </li>
          <li>Town and province of some makers: the Dutch Kadaster, via the PDOK Locatieserver.</li>
          <li>Dutch makers added by hand, with the source for each maker.</li>
          <li>Contributions from users (CC0).</li>
          {socialEnabled && <li>Reviews: by the tasters who wrote them.</li>}
        </ul>
      </Block>
      <Block title="Photos">
        <p>
          Catalogue photos come from <Ext href="https://commons.wikimedia.org">Wikimedia Commons</Ext>, with the author and licence for each photo. Photos you
          take yourself remain yours{socialEnabled ? ' and are kept privately in your account' : ' and stay on your device'}.
        </p>
      </Block>
      <Block title="Typeface, icons and software">
        <ul>
          <li>
            Typeface <Ext href="https://github.com/schibsted/schibsted-grotesk">Schibsted Grotesk</Ext>, SIL Open Font License 1.1.
          </li>
          <li>
            Icons by <Ext href="https://lucide.dev">Lucide</Ext>, ISC licence.
          </li>
          <li>React, React Router, Workbox and Tailwind CSS (MIT), Dexie (Apache 2.0){monitoringEnabled ? ', Sentry SDK (MIT)' : ''}.</li>
        </ul>
      </Block>
      <Block title="The app itself">
        <p>Code, design and text: © 2026 à point, all rights reserved. The data above keeps its own licence.</p>
      </Block>
    </>
  );
}

function PrivacyNl() {
  return (
    <>
      <Block>
        <p className="text-[17px] text-crust">
          {socialEnabled
            ? 'Geen cookies, geen advertenties, geen tracking. Rondkijken en recensies lezen kan zonder account. Je kaasplank staat privé in je account.'
            : 'Geen account, geen cookies, geen advertenties, geen tracking. Je kaasplank staat op je eigen toestel.'}
        </p>
      </Block>
      <Block title="Je kaasplank">
        <p>
          {socialEnabled
            ? 'Je kazen, scores, notities, foto’s, kaasboeren en verlanglijst staan privé in je account bij de databasedienst Supabase (foto’s in een afgeschermde map). Via de app kan alleen jij erbij; de beheerder van à point kan er technisch bij via het beheerscherm van Supabase. Zolang je bent ingelogd staat er een kopie in je browser, zodat de app snel is en offline werkt. Bij uitloggen gaat die weg.'
            : 'Je kazen, scores, notities, foto’s, kaasboeren en verlanglijst staan in de opslag van je browser. Niemand anders kan erbij. Wis je de websitegegevens, dan is alles weg.'}
        </p>
        <p>
          Een stinkertje is een link met de kaas, je score, je notitie en {socialEnabled ? 'je weergavenaam (als je bent ingelogd)' : 'je naam'}. Wie de link
          krijgt, kan dat lezen. Er gaat niets via een server van à point.
        </p>
      </Block>
      <Block title="Wat de app verstuurt">
        <ul>
          <li>
            <strong>Openen.</strong> De server van de app ziet, zoals bij elke website, je IP-adres en browser.
          </li>
          <li>
            <strong>Foto's en Wikipedia-teksten.</strong> Die haalt je browser rechtstreeks bij Wikimedia, dat je IP-adres ziet (
            <Ext href="https://foundation.wikimedia.org/wiki/Policy:Privacy_policy">privacybeleid</Ext>). Daarna komen ze uit de opslag op je toestel.
          </li>
          <li>
            <strong>Links naar andere sites</strong> openen pas als je erop tikt.
          </li>
          {communityEnabled && (
            <li>
              <strong>Voorstellen.</strong> Stel je een kaas, maker of verbetering voor, dan bewaart Supabase je voorstel, de tijd en je account-id (zonder
              inlog een anoniem account). Beheerders krijgen het per e-mail via Resend, zonder je naam of e-mailadres. Goedgekeurde aanvullingen zijn openbaar
              (CC0).
            </li>
          )}
          {monitoringEnabled && (
            <li>
              <strong>Foutmeldingen.</strong> Loopt de app vast, dan gaat een foutrapport naar Sentry: de fout, het scherm (zonder zoekgegevens of stinkertje),
              de versie en het soort browser en toestel. Geen naam, geen IP-adres, niets van je plank.
            </li>
          )}
        </ul>
      </Block>
      {socialEnabled && (
        <Block title="Account en recensies">
          <p>Lezen kan zonder account. Voor je kaasplank, volgen, reageren en delen log je in met Google en kies je een weergavenaam.</p>
          <ul>
            <li>
              <strong>Inloggen.</strong> Google geeft je naam, e-mailadres en een link naar je profielfoto door aan Supabase, waar à point draait. Andere
              gebruikers zien die niet; alleen de beheerder kan ze inzien in Supabase. Je inlog blijft in je browser tot je uitlogt. Zie het privacybeleid van{' '}
              <Ext href="https://policies.google.com/privacy?hl=nl">Google</Ext> en <Ext href="https://supabase.com/privacy">Supabase</Ext>.
            </li>
            <li>
              <strong>Openbaar.</strong> Je weergavenaam, sinds wanneer je meedoet, en van elke gedeelde recensie: de kaas, je sterren, de datum, smaaknoten,
              textuur, smaakprofiel, notities, wat je erbij dronk en at, en de leeftijd van de kaas. Ook wie je volgt en wie jou volgen. Hoe vaak iemand
              ‘stinkerig’ riep bij een recensie is openbaar; wie dat deed, ziet alleen de schrijver, als melding.
            </li>
            <li>
              <strong>Lijst met proevers.</strong> Standaard sta je erin. Uitzetten kan onder Profiel › Account en privacy.
            </li>
            <li>
              <strong>Nooit gedeeld.</strong> Met wie je at, waar je kocht, wat je betaalde, je foto's en de rest van je kaasplank.
            </li>
            <li>
              <strong>Jij bepaalt.</strong> Delen kies je per proefmoment. Zet je het uit, of verwijder je het proefmoment of de kaas, dan verdwijnt de recensie
              ook online. Verwijder je je account (Profiel › Account en privacy), dan gaat alles weg: profiel, recensies, reacties, wie je volgt, je kaasplank met
              foto's en je inlog.
            </li>
            <li>
              <strong>Melden.</strong> Meld je een recensie, dan bewaren we wie meldde en waarom, alleen voor de beheerder.
            </li>
          </ul>
        </Block>
      )}
      {CONTACT && (
        <Block title="Vragen">
          <p>
            Vragen over privacy? <Ext href={CONTACT}>Neem contact op</Ext>.
          </p>
        </Block>
      )}
    </>
  );
}

function PrivacyEn() {
  return (
    <>
      <Block>
        <p className="text-[17px] text-crust">
          {socialEnabled
            ? 'No cookies, no ads, no tracking. You can browse and read reviews without an account. Your cheese board is kept privately in your account.'
            : 'No account, no cookies, no ads, no tracking. Your cheese board stays on your own device.'}
        </p>
      </Block>
      <Block title="Your cheese board">
        <p>
          {socialEnabled
            ? 'Your cheeses, ratings, notes, photos, cheese shops and wishlist are kept privately in your account with the database service Supabase (photos in a protected folder). Through the app only you can see them; the administrator of à point can technically access them through the Supabase dashboard. While you are signed in, a copy is kept in your browser so the app is fast and works offline. Signing out removes it.'
            : 'Your cheeses, ratings, notes, photos, cheese shops and wishlist are kept in your browser’s storage. Nobody else can see them. If you clear the site data, everything is gone.'}
        </p>
        <p>
          A stinker is a link containing the cheese, your rating, your note and {socialEnabled ? 'your display name (if you are signed in)' : 'your name'}.
          Anyone who gets the link can read it. Nothing goes through an à point server.
        </p>
      </Block>
      <Block title="What the app sends">
        <ul>
          <li>
            <strong>Opening the app.</strong> Like any website, the server hosting the app sees your IP address and browser.
          </li>
          <li>
            <strong>Photos and Wikipedia texts.</strong> Your browser fetches these directly from Wikimedia, which sees your IP address (
            <Ext href="https://foundation.wikimedia.org/wiki/Policy:Privacy_policy">privacy policy</Ext>). After that they come from storage on your device.
          </li>
          <li>
            <strong>Links to other sites</strong> only open when you tap them.
          </li>
          {communityEnabled && (
            <li>
              <strong>Suggestions.</strong> When you suggest a cheese, maker or correction, Supabase stores your suggestion, the time and your account id
              (without signing in, an anonymous account). Administrators receive it by email via Resend, without your name or email address. Approved
              additions are public (CC0).
            </li>
          )}
          {monitoringEnabled && (
            <li>
              <strong>Error reports.</strong> If the app crashes, an error report goes to Sentry: the error, the screen (without search terms or stinker
              contents), the app version and the type of browser and device. No name, no IP address, nothing from your board.
            </li>
          )}
        </ul>
      </Block>
      {socialEnabled && (
        <Block title="Account and reviews">
          <p>Reading needs no account. For your cheese board, following, reacting and sharing, you sign in with Google and choose a display name.</p>
          <ul>
            <li>
              <strong>Signing in.</strong> Google passes your name, email address and a link to your profile picture to Supabase, where à point runs. Other users
              cannot see these; only the administrator can view them in Supabase. You stay signed in in your browser until you sign out. See the privacy
              policies of <Ext href="https://policies.google.com/privacy?hl=en">Google</Ext> and <Ext href="https://supabase.com/privacy">Supabase</Ext>.
            </li>
            <li>
              <strong>Public.</strong> Your display name, when you joined, and for every review you share: the cheese, your stars, the date, tasting notes,
              texture, taste profile, notes, what you drank and ate with it, and the age of the cheese. Also who you follow and who follows you. How often someone
              called a review ‘stinky’ is public; who did so is shown only to the author, as a notification.
            </li>
            <li>
              <strong>List of tasters.</strong> You are in it by default. You can turn this off under Profile › Account and privacy.
            </li>
            <li>
              <strong>Never shared.</strong> Who you ate with, where you bought, what you paid, your photos and the rest of your cheese board.
            </li>
            <li>
              <strong>You decide.</strong> You choose to share per tasting. Turn it off, or delete the tasting or the cheese, and the review disappears online
              too. Delete your account (Profile › Account and privacy) and everything goes: profile, reviews, reactions, who you follow, your cheese board with
              photos and your login.
            </li>
            <li>
              <strong>Reporting.</strong> If you report a review, we store who reported it and why, for the administrator only.
            </li>
          </ul>
        </Block>
      )}
      {CONTACT && (
        <Block title="Questions">
          <p>
            Questions about privacy? <Ext href={CONTACT}>Get in touch</Ext>.
          </p>
        </Block>
      )}
    </>
  );
}

function RulesNl() {
  return (
    <>
      <Block>
        <p className="text-[17px] text-crust">Recensies zijn van kaasliefhebbers voor kaasliefhebbers. Een paar afspraken.</p>
      </Block>
      <Block title="Wat erin hoort">
        <ul>
          <li>Je eigen ervaring: hoe de kaas smaakte, hoe oud hij was, wat je erbij dronk en at.</li>
          <li>Eerlijk en vriendelijk, ook als je hem niet lekker vond.</li>
        </ul>
      </Block>
      <Block title="Wat er niet in hoort">
        <ul>
          <li>Reclame, links, webwinkels of iets te koop aanbieden.</li>
          <li>Beledigingen, discriminatie, haat of bedreigingen.</li>
          <li>Namen of andere gegevens van anderen.</li>
          <li>Nep-recensies, of je eigen kaas aanprijzen als maker of verkoper zonder dat te zeggen.</li>
          <li>Een weergavenaam die zich voordoet als iemand anders, een bedrijf of de app.</li>
        </ul>
      </Block>
      <Block title="Wat er gebeurt">
        <p>
          Past een recensie niet? Tik op <strong>Melden</strong>. Een beheerder kan hem verbergen. Wie zich herhaaldelijk niet aan de afspraken houdt, kan niet
          meer delen.
        </p>
        <p>Je recensie blijft van jou. Door te delen mag à point hem tonen zolang hij gedeeld is.</p>
      </Block>
    </>
  );
}

function RulesEn() {
  return (
    <>
      <Block>
        <p className="text-[17px] text-crust">Reviews are by cheese lovers, for cheese lovers. A few ground rules.</p>
      </Block>
      <Block title="What belongs in a review">
        <ul>
          <li>Your own experience: how the cheese tasted, how old it was, what you drank and ate with it.</li>
          <li>Honest and kind, even if you didn’t like it.</li>
        </ul>
      </Block>
      <Block title="What doesn’t">
        <ul>
          <li>Advertising, links, web shops or offering things for sale.</li>
          <li>Insults, discrimination, hate or threats.</li>
          <li>Names or other details of other people.</li>
          <li>Fake reviews, or promoting your own cheese as a maker or seller without saying so.</li>
          <li>A display name that impersonates someone else, a company or the app.</li>
        </ul>
      </Block>
      <Block title="What happens">
        <p>
          See a review that doesn’t fit? Tap <strong>Report</strong>. An administrator can hide it. Anyone who repeatedly breaks the rules can no longer share.
        </p>
        <p>Your review remains yours. By sharing it you allow à point to show it for as long as it is shared.</p>
      </Block>
    </>
  );
}

export const SourcesBody = lang === 'en' ? SourcesEn : SourcesNl;
export const PrivacyBody = lang === 'en' ? PrivacyEn : PrivacyNl;
export const RulesBody = lang === 'en' ? RulesEn : RulesNl;
