import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { communityEnabled } from '../lib/community';
import { monitoringEnabled } from '../lib/monitoring';
import { CHANGELOG, COMMIT, VERSION } from '../lib/version';
import { Card, Page, Section } from '../ui/layout';

const CONTACT = import.meta.env.VITE_CONTACT_URL;

/** Over à point, met de subpagina's Bronnen & licenties en Privacy (#/over/bronnen, #/over/privacy). */
export default function About() {
  const { part } = useParams();
  if (part === 'bronnen') return <Sources />;
  if (part === 'privacy') return <Privacy />;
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
          Je persoonlijke kaasplank: leg speciaalkazen vast bij de kaasboer, beoordeel ze en zie op welke leeftijd ze het lekkerst zijn. Alles staat op je eigen
          toestel en werkt ook zonder internet.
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
          <Row to="/over/privacy" title="Privacy" text="Wat er op je toestel blijft en wat de app verstuurt" />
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
            <li>Plaats en provincie van sommige makers: open data van het Kadaster, via de PDOK Locatieserver.</li>
            <li>Nederlandse makers die met de hand zijn toegevoegd, met de bron bij elke maker.</li>
            <li>Aanvullingen van gebruikers in de gedeelde catalogus: vrij te gebruiken (CC0), net als Wikidata.</li>
          </ul>
        </Prose>
      </Section>

      <Section title="Foto's">
        <Prose>
          <p>
            Catalogusfoto's komen van <Ext href="https://commons.wikimedia.org">Wikimedia Commons</Ext>. Bij elke foto staan de maker en de licentie (bijvoorbeeld
            CC BY-SA of publiek domein). Foto's die je zelf maakt, blijven van jou en staan alleen op je toestel.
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
            à point heeft geen account, geen cookies, geen advertenties en volgt je niet. Je kaasplank staat op je eigen toestel.
          </p>
        </Prose>
      </Section>

      <Section title="Wat op je toestel blijft">
        <Prose>
          <p>
            Je kazen, scores, notities, foto's, kaasboeren en verlanglijst staan alleen in de opslag van je browser op dit toestel. Niemand anders kan erbij, ook
            de maker van de app niet. Wis je de app of de websitegegevens in je browser, dan is alles weg; maak daarom af en toe een back-up (Instellingen).
          </p>
          <p>
            Een back-up is een bestand dat je zelf bewaart. Een stinkertje is een link met de kaas, je score, je notitie en je naam erin: wie de link krijgt, kan
            dat lezen. Er gaat niets via een server van à point.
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
                <strong>De gedeelde catalogus.</strong> Stel je een kaas of maker voor, dan krijg je bij de databasedienst Supabase een anoniem account, zonder naam
                of e-mailadres. Bewaard worden je voorstel, de tijd en een willekeurig account-id dat via de app voor niemand te lezen is. Je scores en notities gaan
                nooit mee. Goedgekeurde aanvullingen zijn openbaar en vrij te gebruiken (CC0). Beheerders loggen in met hun e-mailadres.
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
