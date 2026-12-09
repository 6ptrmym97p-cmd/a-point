# à point naast andere kaassites en kaas-apps

Vergeleken op 9 december 2026, met wat de sites en de App Store-pagina's zelf zeggen. Doel: zien wat grote kaassites
en "Vivino voor kaas"-apps bieden, en overnemen wat à point beter maakt.

## Wat de anderen hebben

| Site of app | Omvang | Bladeren en zoeken | Sociaal |
| --- | --- | --- | --- |
| [cheese.com](https://www.cheese.com/all-cheeses/) | ruim 2.000 kazen | op naam (A–Z), land, melk, textuur, type en kleur; *alle* landen in één overzicht | geen |
| [AnyCheese](https://anycheese.com/explore/) | onbekend | per land of regio, melk en textuur; per kaas land, melk, textuur en smaak | geen |
| [Cultured](https://apps.apple.com/app/id6757987878) | 8.200 kazen van 1.900 kaasmakers uit 55 landen | zoeken, verlanglijst | cijfer voor textuur, smaak en geheel; notities en foto's |
| [Cheesr](https://apps.apple.com/us/app/-/id6749375658) | onbekend | eigen verzameling met notities en combinaties | samen proeven (proeverij met vrienden, naast elkaar scoren), volgen |
| [Fromag.io](https://apps.apple.com/us/app/-/id6738923994) | onbekend | | tijdlijn van vrienden, beoordelen en recenseren |
| [Cheezus](https://apps.apple.com/us/app/cheezus/id1501542846) | onbekend | kaas herkennen met de camera | volgens recensies weinig: geen cijfers of eigen notities |
| [Fromage](https://apps.apple.com/au/app/fromage/id298883838) | onbekend | lijsten *Proberen*, *Kopen* en *Favorieten* | geen; 1 tot 5 sterren, eigen notities |
| [Vivino](https://apps.apple.com/app/id414461255) (wijn, het voorbeeld) | 16 miljoen wijnen van 245.000 wijnhuizen | wijnhuis, streek, druif, stijl; toplijsten | gemiddelde van alle beoordelingen, *smaakkenmerken* (de woorden die proevers het vaakst gebruiken), smaakprofiel per stijl en streek, volgen |

## Waar à point staat (versie 0.12.0)

- **2.788 kazen uit 105 landen**, waarvan 307 met een beschermde naam (276 met BOB of BGA volgens het EU-register, de rest vooral Zwitserse AOP's), en **2.423
  kaasmakers uit 36 landen** uit officiële registers. Meer kazen dan cheese.com; minder dan Cultured, maar Cultured telt
  per product van een maker en à point vooral per soort.
- Zoeken op naam, maker, streek en land; filteren op stijl, melk, land en beschermde naam; sorteren op aanbevolen, best
  beoordeeld of A–Z.
- Sociaal zoals Vivino: gemiddelde sterren van alle proevers op elke kaas, recensies met notities, smaak, drankje en
  combinaties, proosten op recensies, proevers volgen, een tijdlijn, toplijsten en populair deze maand.
- Kaasmakers als wijnhuizen: een makerpagina met plaats, regio, erkenningsnummer en zijn kazen.

## Overgenomen in deze ronde

1. **Smaakkenmerken zoals Vivino** (`src/lib/social/taste.ts`, op de kaaspagina onder *Recensies*): *Proevers proeven*
   toont de smaaknoten die het vaakst terugkomen, met hoe vaak, plus waar proevers de kaas bij aten en wat ze erbij dronken.
2. **Alle landen, zoals cheese.com** (`src/pages/Discover.tsx`): naast de knoppen voor de landen met de meeste kazen een
   keuzelijst met alle landen en het aantal kazen per land.
3. **Beschermde naam als filter en op de kaaspagina**: de knop *Beschermd* toont alleen kazen met een AOP/BOB of IGP/BGA;
   op de kaaspagina staat welke bescherming en het dossiernummer in het EU-register.
4. **Officiële gegevens waar het kan**: de beschermde kazen uit eAmbrosia (36 nieuwe), officiële namen in plaats van
   rommelige lijstnamen, en 37 dubbele kazen samengevoegd (oude links en recensies blijven werken).

## Nog te doen

- **Meer kazen.** Wikidata kent duizenden kazen meer dan de catalogus nu laat zien (het script slaat kazen zonder land
  van herkomst en zonder Nederlandse of Engelse naam over). Verbreden kan zodra `query.wikidata.org` weer bereikbaar is
  vanuit de bouwomgeving. Voor kazen per maker (zoals Cultured) is Open Food Facts de grootste open bron, onder de ODbL.
- **Cijfer per onderdeel** (Cultured): textuur, smaak en geheel apart. à point heeft al een smaakprofiel (intensiteit,
  zout, rijpheid, body) en textuur; een apart cijfer per onderdeel kan erbij.
- **Samen proeven** (Cheesr): een proeverij aanmaken, kazen naast elkaar scoren en de uitslag delen.
- **Smaakprofiel met niveaus** (Vivino): per stijl en land laten zien wat je proefde en lekker vond.
- **Kaas herkennen met de camera** (Cheezus, Vivino): etiket scannen en de kaas voorstellen.
