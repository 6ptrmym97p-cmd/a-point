import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { communityEnabled } from '../lib/community';
import { monitoringEnabled } from '../lib/monitoring';
import { socialEnabled } from '../lib/social';
import { CHANGELOG, COMMIT, VERSION } from '../lib/version';
import { Card, Page, Section } from '../ui/layout';

const CONTACT = import.meta.env.VITE_CONTACT_URL;

/** Over à point, met de subpagina's Bronnen & licenties, Privacy en Spelregels (#/over/bronnen, …). */
export default function About() {
  const { part } = useParams();
  if (part === 'bronnen') return <Sources />;
  if (part === 'privacy') return <Privacy />;
  if (part === 'spelregels') return <Rules />;
  return <Overview />;
}

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="font-medium text-crust underline decoration-line underline-offset-2 hover:decoration-crust">
      {children}
    </a>
  );
}

function Row({ to, title, text }: { to: string; title: string; text: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 border-b border-line px-1 py-4 last:border-b-0">
      <span className="flex-1">
        <span className="block font-medium text-crust">{title}</span>
        <span className="block text-sm text-muted">{text}</span>
      </span>
      <ChevronRight size={20} className="shrink-0 text-muted" />
    </Link>
  );
}

function Prose({ children }: { children: ReactNode }) {
  return <div className="space-y-3 text-[15px] leading-relaxed text-ink [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">{children}</div>;
}

function Overview() {
  return (
    <Page back title="Over à point">
      <Section>
        <div className="flex items-center gap-4">
          <img src="icon.svg" alt="" className="h-16 w-16 rounded-2xl" />
          <div>
            <div className="font-serif text-2xl text-crust">à point</div>
            <div className="text-sm text-muted">
              Versie {VERSION}
              {COMMIT !== 'lokaal' && <span> · {COMMIT}</span>}
            </div>
          </div>
        </div>
        <p className="mt-4 text-[15px] text-ink">
          {socialEnabled
            ? 'Ontdek kazen en kaasmakers uit de hele wereld, houd bij wat je proeft en lees wat andere proevers ervan vinden. Zoals een wijnapp, maar dan voor kaas: met sterren, proefnotities, wat je erbij dronk en op welke leeftijd een kaas het lekkerst is.'
            : 'Ontdek kazen en kaasmakers uit de hele wereld, houd bij wat je proeft en zie op welke leeftijd een kaas het lekkerst is.'}
        </p>
        {CONTACT && (
          <p className="mt-3 text-[15px] text-ink">
            Vragen, een fout gevonden of een idee? <Ext href={CONTACT}>Neem contact op</Ext>.
          </p>
        )}
      </Section>

      <Section>
        <Card className="px-3">
          <Row to="/over/bronnen" title="Bronnen en licenties" text="Waar de catalogus, foto's en het lettertype vandaan komen" />
          <Row to="/over/privacy" title="Privacy" text={socialEnabled ? 'Wat er in je account staat en wat de app verstuurt' : 'Wat er op je toestel staat en wat de app verstuurt'} />
          {socialEnabled && <Row to="/over/spelregels" title="Spelregels" text="Wat wel en niet in een recensie hoort" />}
        </Card>
      </Section>

      <Section title="Wat is er nieuw">
        <div className="space-y-5">
          {CHANGELOG.map((r) => (
            <div key={r.version}>
              <h3 className="text-sm font-medium text-muted">
                Versie {r.version} · {new Date(r.date).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px] text-ink">
                {r.items.map((it) => (
                  <li key={it}>{it}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <p className="mt-10 text-center text-sm text-muted">© 2026 à point. Alle rechten voorbehouden.</p>
    </Page>
  );
}

function Sources() {
  return (
    <Page back title="Bronnen en licenties">
      <Section title="De catalogus">
        <Prose>
          <p>De catalogus van kazen en makers is samengesteld uit open bronnen. Bij elke kaas en maker staat waar de gegevens vandaan komen.</p>
          <ul>
            <li>
              <Ext href="https://www.wikidata.org">Wikidata</Ext>: kazen, kenmerken en makers. Vrij te gebruiken (
              <Ext href="https://creativecommons.org/publicdomain/zero/1.0/deed.nl">CC0</Ext>).
            </li>
            <li>
              <Ext href="https://www.wikipedia.org">Wikipedia</Ext>: lijsten van kazen per land en melksoort, en de inleiding bij een kaas. Onder{' '}
              <Ext href="https://creativecommons.org/licenses/by-sa/4.0/deed.nl">CC BY-SA 4.0</Ext>; bij elke kaas staat het artikel of de lijst.
            </li>
            <li>
              <Ext href="https://www.openstreetmap.org/copyright">OpenStreetMap</Ext>: kaasboerderijen en kaasmakerijen. © OpenStreetMap-bijdragers, onder de{' '}
              <Ext href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License (ODbL)</Ext>. De makerslijst die deze gegevens bevat valt daarom
              ook onder de ODbL.
            </li>
            <li>
              <Ext href="https://cokz.nl/zuivel/register/">COKZ</Ext>: de openbare registers van erkende zuivelbedrijven in Nederland. Daaruit komen kaasboerderijen
              en kaasmakerijen die zelf kaas maken; alleen naam en woonplaats, geen adres.
            </li>
            <li>
              <Ext href="https://webgate.ec.europa.eu/tracesnt/directory/publication/establishment/index">TRACES</Ext> (Europese Commissie): de lijsten van
              erkende zuivelbedrijven van de andere EU-landen, de EER-landen en Zwitserland, en van de bedrijven die van daarbuiten zuivel naar de EU
              mogen leveren, zoals in het Verenigd Koninkrijk, de Verenigde Staten en Canada. Daaruit komen kaasmakerijen, kaasboerderijen en affineurs;
              alleen naam, woonplaats, regio en erkenningsnummer, geen adres.
            </li>
            <li>
              <Ext href="https://webgate.ec.europa.eu/eambrosia-api/">eAmbrosia</Ext> (Europese Commissie): het register van beschermde benamingen. Daaruit
              komt welke kazen een beschermde oorsprongsbenaming (BOB, AOP) of geografische aanduiding (BGA, IGP) hebben, met hun officiële naam, en de
              beschermde kazen die nog niet in de catalogus stonden. Hergebruik met bronvermelding (besluit 2011/833/EU).
            </li>
            <li>Plaats en provincie van sommige makers: open data van het Kadaster, via de PDOK Locatieserver.</li>
            <li>Nederlandse makers die met de hand zijn toegevoegd, met de bron bij elke maker.</li>
            <li>Aanvullingen van gebruikers in de gedeelde catalogus: vrij te gebruiken (CC0), net als Wikidata.</li>
            {socialEnabled && <li>Recensies: van de proevers die ze schreven. Zij geven à point toestemming om ze te tonen zolang ze gedeeld zijn.</li>}
          </ul>
        </Prose>
      </Section>

      <Section title="Foto's">
        <Prose>
          <p>
            Catalogusfoto's komen van <Ext href="https://commons.wikimedia.org">Wikimedia Commons</Ext>. Bij elke foto staan de maker en de licentie (bijvoorbeeld
            CC BY-SA of publiek domein). Foto's die je zelf maakt, blijven van jou{socialEnabled ? ' en staan privé in je account' : ' en staan alleen op je toestel'}.
          </p>
        </Prose>
      </Section>

      <Section title="Lettertype, pictogrammen en software">
        <Prose>
          <ul>
            <li>
              Lettertype <Ext href="https://github.com/schibsted/schibsted-grotesk">Schibsted Grotesk</Ext>, onder de SIL Open Font License 1.1.
            </li>
            <li>
              Pictogrammen van <Ext href="https://lucide.dev">Lucide</Ext>, ISC-licentie.
            </li>
            <li>Gebouwd met React, React Router, Workbox en Tailwind CSS (MIT) en Dexie (Apache 2.0){monitoringEnabled ? ', foutmonitoring met de Sentry SDK (MIT)' : ''}.</li>
          </ul>
        </Prose>
      </Section>

      <Section title="De app zelf">
        <Prose>
          <p>De code, vormgeving en teksten van à point: © 2026, alle rechten voorbehouden. De gegevens hierboven houden hun eigen licentie.</p>
        </Prose>
      </Section>
    </Page>
  );
}

function Privacy() {
  return (
    <Page back title="Privacy">
      <Section>
        <Prose>
          <p className="text-[17px] text-crust">
            {socialEnabled
              ? 'à point heeft geen cookies en geen advertenties en volgt je niet. Rondkijken en recensies lezen kan zonder account. Je eigen kaasplank bewaar je privé in je account, zodat je hem op al je apparaten hebt.'
              : 'à point heeft geen account, geen cookies, geen advertenties en volgt je niet. Je kaasplank staat op je eigen toestel.'}
          </p>
        </Prose>
      </Section>

      <Section title="Je kaasplank">
        <Prose>
          <p>
            {socialEnabled
              ? 'Je kazen, scores, notities, foto’s, kaasboeren en verlanglijst staan privé in je account bij de databasedienst Supabase (je foto’s in een afgeschermde map), zodat je ze op al je apparaten hebt en niets kwijtraakt als een toestel stukgaat. Via de app kan alleen jij erbij; technisch kan alleen de beheerder van à point er via het beheerscherm van Supabase bij. Zodat de app snel is en ook zonder internet werkt, staat zolang je bent ingelogd een kopie in de opslag van je browser. Bij uitloggen halen we die weg.'
              : 'Je kazen, scores, notities, foto’s, kaasboeren en verlanglijst staan in de opslag van je browser op dit toestel. Niemand anders kan erbij, ook de maker van de app niet. Wis je de websitegegevens in je browser, dan is alles weg.'}
          </p>
          <p>
            Een stinkertje is een link met de kaas, je score, je notitie en {socialEnabled ? 'je weergavenaam (als je bent ingelogd)' : 'je naam'} erin: wie de
            link krijgt, kan dat lezen. Er gaat niets via een server van à point.
          </p>
        </Prose>
      </Section>

      <Section title="Wat de app verstuurt">
        <Prose>
          <ul>
            <li>
              <strong>Het openen van de app.</strong> De server waar de app op staat, ontvangt zoals bij elke website je IP-adres en het soort browser.
            </li>
            <li>
              <strong>Catalogusfoto's en Wikipedia-teksten.</strong> Die haalt je browser rechtstreeks op bij de Wikimedia Foundation (Wikimedia Commons en
              Wikipedia), die daarbij je IP-adres ziet; zie hun <Ext href="https://foundation.wikimedia.org/wiki/Policy:Privacy_policy">privacybeleid</Ext>. Eenmaal
              bekeken komen ze uit de opslag op je toestel.
            </li>
            <li>
              <strong>Links naar andere sites</strong> (kaart, website van een maker, TasteAtlas) openen alleen als je erop tikt.
            </li>
            {communityEnabled && (
              <li>
                <strong>Voorstellen voor de catalogus.</strong> Kaasmakers voeg je niet zelf toe: je stelt ze voor (of een kaas, of een verbetering). Bij de
                databasedienst Supabase worden dan je voorstel, de tijd en je account-id bewaard (ben je niet ingelogd, dan een anoniem account zonder naam of
                e-mailadres). De beheerders krijgen het voorstel te zien en per e-mail toegestuurd via de maildienst Resend, zonder je naam of e-mailadres. Je
                scores en notities gaan nooit mee. Goedgekeurde aanvullingen zijn openbaar en vrij te gebruiken (CC0).
              </li>
            )}
            {monitoringEnabled && (
              <li>
                <strong>Foutmeldingen.</strong> Loopt de app vast, dan gaat een foutrapport naar de foutmonitoringsdienst Sentry: de foutmelding, het scherm (zonder
                zoekgegevens of de inhoud van een stinkertje), de versie van de app en het soort browser en toestel. Geen naam, geen IP-adres en niets van je plank.
              </li>
            )}
          </ul>
        </Prose>
      </Section>

      {socialEnabled && (
        <Section title="Account en recensies">
          <Prose>
            <p>Lezen kan iedereen, zonder account. Voor je eigen kaasplank, volgen, proosten en delen log je in met Google; om mee te doen kies je een weergavenaam.</p>
            <ul>
              <li>
                <strong>Inloggen.</strong> Google geeft je naam, e-mailadres en een link naar je profielfoto door aan de databasedienst Supabase, waar à point
                draait. Die gegevens zijn via de app voor niemand te zien, ook niet voor andere gebruikers; alleen de beheerder van à point kan ze in het
                beheerscherm van Supabase inzien. Je inlog blijft in de opslag van je browser bewaard tot je uitlogt. Zie ook het privacybeleid van{' '}
                <Ext href="https://policies.google.com/privacy?hl=nl">Google</Ext> en <Ext href="https://supabase.com/privacy">Supabase</Ext>.
              </li>
              <li>
                <strong>Openbaar.</strong> Je weergavenaam, sinds wanneer je meedoet, en van elke recensie die je deelt: de kaas, je sterren, de datum, smaaknoten,
                textuur, smaakprofiel, notities, wat je erbij dronk en at, en de leeftijd van de kaas. Ook wie je volgt en wie jou volgen is openbaar, net als
                bij andere sociale apps. Hoeveel proosts een recensie kreeg is openbaar, wie er proostte niet. Iedereen kan dat lezen, ook zonder account.
              </li>
              <li>
                <strong>In de lijst met proevers.</strong> Standaard sta je met je weergavenaam in de lijst met proevers, zodat anderen je vanaf het begin kunnen
                vinden en volgen. Wil je dat niet, zet het dan uit onder Profiel › Account en privacy (of meteen bij het kiezen van je naam). Dan zien anderen je alleen nog bij
                recensies die je zelf deelt.
              </li>
              <li>
                <strong>Nooit gedeeld.</strong> Met wie je at, bij welke kaasboer je kocht, wat je betaalde, je foto's en de rest van je kaasplank. Die staan
                privé in je account (zie Je kaasplank).
              </li>
              <li>
                <strong>Jij bepaalt.</strong> Delen staat de eerste keer uit en gaat per proefmoment. Zet je het uit of verwijder je het proefmoment, dan verdwijnt de
                recensie ook online, net als wanneer je de kaas van je plank haalt. Volgen, ontvolgen en een proost intrekken kan altijd. Bij uitloggen halen we je
                kaasplank van het toestel; hij blijft in je account. Onder Profiel › Account en privacy verwijder je je account: dan gaan je profiel, je
                recensies, je proosts, wie je volgt, je kaasplank met foto's en je inlog weg, online en op het toestel.
              </li>
              <li>
                <strong>Melden.</strong> Meld je een recensie, dan bewaren we wie meldde en waarom, alleen voor de beheerder. De schrijver ziet niet wie meldde.
              </li>
            </ul>
          </Prose>
        </Section>
      )}

      {CONTACT && (
        <Section title="Vragen">
          <Prose>
            <p>
              Vragen over privacy? <Ext href={CONTACT}>Neem contact op</Ext>.
            </p>
          </Prose>
        </Section>
      )}

      <p className="mt-10 text-center text-sm text-muted">Laatst bijgewerkt: 9 december 2026</p>
    </Page>
  );
}

/** Huisregels voor recensies. Kort en in gewone taal. */
function Rules() {
  return (
    <Page back title="Spelregels">
      <Section>
        <Prose>
          <p className="text-[17px] text-crust">Recensies op à point zijn van kaasliefhebbers voor kaasliefhebbers. Een paar afspraken houden het leuk en eerlijk.</p>
        </Prose>
      </Section>
      <Section title="Wat erin hoort">
        <Prose>
          <ul>
            <li>Je eigen ervaring met de kaas: hoe hij smaakte, hoe oud hij was, wat je erbij dronk en at.</li>
            <li>Eerlijk en vriendelijk, ook als je een kaas niet lekker vond.</li>
          </ul>
        </Prose>
      </Section>
      <Section title="Wat er niet in hoort">
        <Prose>
          <ul>
            <li>Reclame, links, webwinkels of iets te koop aanbieden.</li>
            <li>Beledigingen, discriminatie, haat of bedreigingen.</li>
            <li>Namen of andere gegevens van anderen.</li>
            <li>Nep-recensies, of je eigen kaas aanprijzen als maker of verkoper zonder dat te zeggen.</li>
            <li>Een weergavenaam die zich voordoet als iemand anders, een bedrijf of de app.</li>
          </ul>
        </Prose>
      </Section>
      <Section title="Wat er gebeurt">
        <Prose>
          <p>
            Zie je een recensie die niet past? Tik op <strong>Melden</strong>. Een beheerder kijkt ernaar en kan een recensie verbergen. Wie zich herhaaldelijk
            niet aan de afspraken houdt, kan niet meer delen.
          </p>
          <p>
            Je recensie blijft van jou. Door te delen geef je à point toestemming hem te tonen zolang hij gedeeld is. Je kunt hem altijd intrekken of je account
            verwijderen.
          </p>
        </Prose>
      </Section>
      <p className="mt-10 text-center text-sm text-muted">Laatst bijgewerkt: 9 december 2026</p>
    </Page>
  );
}
