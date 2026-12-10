"""Kiest de kaasmakers uit de lijsten van erkende zuivelbedrijven in TRACES (Europese Commissie).

De lijsten gaan over de EU-lidstaten, de EER-landen en Zwitserland (zelfde regels als in de EU) en over de landen
buiten Europa die zuivel naar de EU mogen leveren (Verenigd Koninkrijk, Verenigde Staten, Canada, Australië,
Nieuw-Zeeland, Oekraïne, Bosnië en Herzegovina). In die laatste groep staan vooral grote exporteurs, en dus alleen
de kaasmakers onder hen.

Gebruik: python3 scripts/eu-makers.py <cachemap>   (de cache maakt scripts/traces-zuivel.py)
Schrijft scripts/data/eu-makers.json; scripts/build-makers.py zet die makers in src/data/makers-eu.json; wie daar al
bekend was uit hetzelfde land, krijgt alleen plaats, regio en erkenningsnummer erbij.

Hoe er gekozen wordt
- Alleen verwerkers (activiteit PP); verzamelpunten voor rauwe melk (CC) vallen af.
- Alleen bedrijven met een kaaswoord in de naam, per taal: fromagerie, fruitière, Käserei, Sennerei, caseificio,
  latteria, quesería, queijaria, sýrárna, juustola, sirarna, ost, cheese enzovoort. Dat is streng: een boerderij die
  kaas maakt maar 'GAEC du Mont' heet, valt af. Liever een kortere lijst die klopt dan een lange die raadt.
- Grote zuivelconcerns, groothandels, ijsmakers en dergelijke vallen af (UIT), net als losse uitzonderingen (NIET).
- Nederland staat er niet in: daarvoor is het register van het COKZ preciezer (scripts/cokz-makers.py).
- Buiten de EU staan bekende kaasmakers zonder kaaswoord in de naam er met naam bij (Neal's Yard Dairy, Rogue Creamery);
  'dairy' of 'creamery' alleen zegt te weinig, want daaronder vallen ook melk-, room- en ijsmakers.

Wat er per maker overblijft: de naam zonder rechtsvorm en zonder eigenaarsnamen waar dat kan, de woonplaats, de regio
(Nederlandse naam waar die gangbaar is), het land en het erkenningsnummer. Geen adressen.
"""
import glob, json, os, re, sys, unicodedata

CACHE = sys.argv[1] if len(sys.argv) > 1 else 'cache'
OUT = 'scripts/data/eu-makers.json'
BRON = 'https://webgate.ec.europa.eu/tracesnt/directory/publication/establishment/index'

LAND = {'AT': 'Oostenrijk', 'BE': 'België', 'BG': 'Bulgarije', 'HR': 'Kroatië', 'CY': 'Cyprus', 'CZ': 'Tsjechië',
        'DK': 'Denemarken', 'EE': 'Estland', 'FI': 'Finland', 'FR': 'Frankrijk', 'DE': 'Duitsland', 'GR': 'Griekenland',
        'HU': 'Hongarije', 'IE': 'Ierland', 'IT': 'Italië', 'LV': 'Letland', 'LT': 'Litouwen', 'LU': 'Luxemburg',
        'MT': 'Malta', 'PL': 'Polen', 'PT': 'Portugal', 'RO': 'Roemenië', 'SK': 'Slowakije', 'SI': 'Slovenië',
        'ES': 'Spanje', 'SE': 'Zweden',
        # Buiten de EU: de EER-landen en Zwitserland (zelfde regels), en landen die zuivel naar de EU mogen leveren.
        'CH': 'Zwitserland', 'NO': 'Noorwegen', 'IS': 'IJsland', 'LI': 'Liechtenstein', 'GB': 'Verenigd Koninkrijk',
        'XI': 'Verenigd Koninkrijk', 'US': 'Verenigde Staten', 'CA': 'Canada', 'AU': 'Australië', 'NZ': 'Nieuw-Zeeland',
        'UA': 'Oekraïne', 'BA': 'Bosnië en Herzegovina'}
EU = {'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'PL', 'PT',
      'RO', 'SK', 'SI', 'ES', 'SE'}


def fold(s):
    s = unicodedata.normalize('NFKD', (s or '').lower())
    return ''.join(c for c in s if not unicodedata.combining(c))


# Kaaswoorden per land, op de naam zonder accenten en in kleine letters.
DUITS = r'kase|kaese|kas\b|sennerei|sennhutte|kasmacher'
KAAS = {
    'AT': DUITS, 'DE': DUITS,
    'LU': DUITS + r'|keiserei|fromag',
    # Alleen samenstellingen: 'De Kaastafel' en 'Kaaspoort' zijn winkels. Fromagerie is in het Frans ook de winkel, maar die
    # staan alleen in de lijst als ze zelf kaas verwerken (affineren, snijden, verpakken voor anderen).
    'BE': r'kaasmak|kaasboer|kaashoeve|kaasaffin|kaasmeester|fromagerie|fromager|fromages\b|chevrerie',
    'FR': r'fromag|fruitiere|fruit\.|chevrerie|affinage|affineur|\bcaves? (de|du|des|d)\b|bergerie|\btomme',
    'IT': r'caseific|casear|formagg|latteri[ae]|latticin|\bmalga|stagionat|mozzarell|bufal[ae]\b|bufalat|pecorin|parmigian'
          r'|\bgrana\b|gorgonzol|taleggi|\bfontin|ricott|burrat|provolon|caciocaval|scamorz|robiol|castelmagno|\bbitto\b'
          r'|raschera|murazzano|stracchin|\bcasera\b|fior di latte',
    'ES': r'queser|\bquesos?\b|formatg|gazta|cabrales|manchego|idiazabal|torta del casar|majorero|tetilla|roncal',
    'PT': r'queij',
    'GR': r'(?<!vou)tyro|tiroko|tyria\b|\bfeta\b|graviera|kefalot|kasseri|myzithr|mizithr|manouri|τυρ',
    'CY': r'chees|halloum|hallum|tyrok|τυρ|χαλλουμ',
    'BG': r'mandra|sirene|kashkaval|cheese|сирен|кашкавал|мандра',
    'PL': r'\bser(y|ow|owar\w*|ek)?\b|serowar|oscyp|bryndz|\bsertop|-ser\b',
    'CZ': r'syr',
    'SK': r'syr|bryndz|\bsalas\b',
    'HU': r'sajt',
    'SI': r'sirar|\bsir\b|\bsir-',
    'HR': r'siran|sirev|\bsir\b',
    'RO': r'branz|cascaval|telemea|cheese',
    'DK': r'\bost|ost\b|osteri|gardmejeri|gaardmejeri',
    'SE': r'\bost|ost\b|osteri|ysteri|gardsmejeri|bymejeri',
    'FI': r'juust',
    'EE': r'juust',
    'LV': r'\bsier',
    'LT': r'\bsur(is|io|ine|iai|ines)\b|surine|suriai',
    'IE': r'chees|farmhouse',
    'MT': r'gbejn|cheese',
    # Buiten de EU. Waar een bekende kaasmaker geen kaaswoord in de naam heeft ('Neal's Yard Dairy', 'Rogue Creamery'),
    # staat hij er met naam bij; 'dairy' of 'creamery' alleen zegt te weinig (melk, room, ijs).
    'CH': DUITS + r'|fromag|laiteri|laitiere|caseific|formagg|cheese|alpage|gourmino|lustenberger|walo von muhlenen|\bjumi\b',
    'LI': DUITS + r'|\balpe?\b',
    'NO': r'ysteri|ystepik|\bost\b|ost\b|ostegard|gardsmeieri|munkeby|aalan gard|myrdal gard|synn.ve finden',
    'IS': r'mjolkursamlag|mjolkursamsalan',
    'GB': r'chees|fromag|cheddar|stilton|\bbrie\b|pecorino|halloumi|\bfeta\b|\bcurds\b|appleby creamery|balcombe dairy'
          r'|brinkworth dairy|colston bassett|cropwell bishop|wensleydale creamery|hartington creamery|high weald dairy'
          r'|katy rodger|kingcott dairy|loch arthur|long clawson|neal\W?s yard|nettlebed creamery|stichelton|trethowan'
          r'|courtyard dairy|south caernarfon|connage|dunlop dairy|holden farm dairy',
    'XI': r'chees|ballylisk',
    'US': r'chees|fromag|\bqueso|formagg|farmstead|rogue creamery|vermont creamery|tulip tree creamery|laclare creamery'
          r'|tillamook|ellsworth cooperative creamery',
    'CA': r'chees|fromag',
    'AU': r'chees|fromag|formagg|meredith dairy|yarra valley dairy',
    'NZ': r'chees|fromag',
    'UA': r'chees|syr',
    'BA': r'kaas|\bsir\b|-sir\b|sirana|sirar',
}

# Geen kaasmaker in de zin van deze lijst: concerns, handel, ijs, horeca. Op de opgeschoonde én de oorspronkelijke naam.
UIT = (r'lactalis|savencia|fromageries? bel\b|\bbel (portugal|syry|slovensko|cesko)|syraren bel|sodiaal|danone|nestl|\barla\b'
       r'|frieslandcampina|\bdmk\b|hochland|meggle|\bzott\b|\bemmi\b|parmalat|granarolo|galbani|saputo|ornua|glanbia|kerry'
       r'|dairygold|tirlan|valio|mlekovita|unilever|mondelez|kraft|entremont|eurial|bongrain|lactogal|milcobel|fonterra'
       r'|leerdammer|bayernland|berglandmilch|m(ue|u)ller|ice ?cream|gelat|glace|helado|ismejeri|jaatelo|pizz|catering'
       r'|traiteur|sandwich|logisti|distribu|trading|import|export|grossist|wholesale|food ?service|supermar|hypermar'
       r'|carrefour|auchan|leclerc|intermarche|mercadona|conad|esselunga|kaufland|edeka|delhaize|colruyt|\bmetro\b|makro'
       r'|sligro|bidfood|transgourmet|surgel|congel|frozen|bakery|boulanger|patisser|panific|pasticc|voutyr|yogur|yaourt'
       r'|joghurt|jogurt|marche des fromagers|specialiste du fromage|fromages et detail|groupe odeon|\bkebab|restaura'
       r'|grattugi|\bgrated|reibekase|schmelzk|processed cheese|tavola calda|richesmonts|boursin|kaseservice|ingrosso|consorzio (per la )?tutela'
       # buiten de EU: verpakkers, snijderijen, handel en concerns
       r'|packaging|\bpacking|slicing|conversion|cheesecake|merchants|solutions|ingredient|nutrition|pharma|laborator(y|ies)'
       r'|sargento|great lakes chees|leprino|hilmar|marathon chees|lakeview chees|pacific chees|q-meieriene|\btine sa\b')

# Losse uitzonderingen, per land en erkenningsnummer: geen kaasmaker (NIET) of een naam die de regels niet goed krijgen (NAAM).
NIET = {
    'DK:5335', 'DK:5713',  # opslag (ostelager) van Thise Mejeri, geen eigen maker
    'IS:A017', 'IS:A014', 'IS:A015',  # Mjólkursamsalan: alleen de kaasmakerij in Búðardalur
    'US:3003779908',  # Tillamook: de kaasmakerij in Tillamook zelf, niet de fabriek in Boardman
    # Verenigd Koninkrijk: snijden, verpakken, raspen of groothandel, geen eigen kaas
    'GB:TF 041', 'GB:CQ 568', 'GB:AX 088', 'GB:AX 036', 'GB:VY 262', 'GB:LB 032', 'GB:YE 032', 'GB:DM 030', 'GB:BG 011',
}
NAAM = {
    'FR:42.003.001': 'Mons Fromager-Affineur', 'IT:19 60': 'Caseificio Madonna delle Grazie',
    'IT:18 75': 'Caseificio Zootecnica Silana', 'GR:50. 2172': 'Kalandaridis Tyrokomika',
    'FR:36.077.001': "SAFCF Société d'Affinage de Fromages de Chèvres Fermiers", 'FR:25.308.002': 'Fruitière de Saint-Antoine',
    'IT:03 35': 'Caseificio Sociale Rinascente', 'IT:CE IT 02 2': 'Cooperativa Produttori Latte e Fontina',
    'IT:P8B5Q': 'Caseificio Lippolis', 'IT:CE IT 05 46': 'Caseificio Sociale S. Vito Povolaro',
    'IT:13 65': 'Caseificio Fratelli Del Mastro', 'IT:15 173': 'Caseificio Fior di Bufala',
    'IT:05 361': "Centro Caseario e Agrituristico dell'Altipiano Tambre-Spert-Cansiglio",
    'IT:08 261': "4 Madonne Caseificio dell'Emilia", 'IT:08 613': 'Latteria Sociale S. Giovanni della Fossa',
    'IT:16 148': "Caseificio D'Avanzo", 'IT:42 7': 'Trentingrana',
    'EE:T64': 'Andre Juustufarm', 'BE:M392': 'HNA Kaasmakerij', 'AT:AT 80405 EG': 'Sulzberger Käserebellen',
    'GR:33.2771': 'Tyrokomikes Epicheiriseis D. Santziliotis', 'GR:33. 290': 'Tyrokomikes Epicheiriseis D. Santziliotis',
    'GR:30.3.828': 'Tyrokomikes Epicheiriseis Agios Dimitrios', 'SI:SI M-421': 'Družinska kmetija Štemberger',
    # buiten de EU
    'CH:50411119': 'Froval Laiterie Moderne', 'CH:A65197703': 'Coopérative laitière Vollèges-Bagnes-Sembrancher',
    'CH:92962271': 'Jumi', 'LI:6237': 'Alpe Sücka', 'LI:6239': 'Alp Pradamee',
    'NO:1507': 'Aalan Gård', 'NO:M526': 'Myrdal Gård', 'NO:1528': 'Tingvollost', 'NO:M904': 'Synnøve Finden',
    'NO:M913': 'Synnøve Finden', 'IS:A013': 'Mjólkursamlag KS',
    'NO:1463': 'Lega Ost og Bakst', 'NO:2507': 'Snertingdal Ysteri', 'GB:WY 026': 'Homewood Cheeses',
    'GB:KO 008': 'The Fine Cheese Co.', 'GB:RS 002': 'Wensleydale Creamery', 'GB:SW 049': 'Borough Cheese Company', 'XI:ZU 045': 'Ballylisk of Armagh',
    'AU:3405': 'Warrnambool Cheese and Butter',
    'UA:a-UA-03-13-05-IX-CC- PP': 'Rozhyshchensky Syrzavod', 'UA:06-01-10 MP': 'Andrushivskyi Maslosyrzavod',
    'UA:a-UA-53-02-94-IX-PP': 'Hlobynskyi Maslosyrzavod', 'UA:23-07-41 MP': 'Cheese Club',
    'UA:a-UA-16-18-01-IX-PP': 'Piryatin Cheese Factory', 'UA:23 -08-41 MP': 'Syrorob', 'UA:a-UA-25-11-12-IX-CC-PP': 'Mena Cheese',
}

# Rechtsvormen en dergelijke: weg uit de naam.
# Italiaanse vennootschaps- en coöperatievormen ('SOCIETA' COOPERATIVA AGRICOLA', 'SOC. COOP. AGR.', 'COOP.VA', 'S.C.A.R.L.').
VORM_IT = [
    r"\bsoc\S*\s+(semplice\s+)?(agricola|agr\.?|coop\S*|cooperativa)(\s+(agricola|agr\.?|coop\S*|cooperativa|semplice|v[ao]l?|a\s?r\.?\s?l\.?|s\.?\s?s\.?))*\b\.?",
    r"\bsoc\S*\s+(a\s*)?responsabilita'?\s*limitata(\s*semplificata)?", r"\bsoc\S*\s+in\s+nome\s+collettivo", r"\bin nome collettivo\b",
    r"\bsoc\S*\s+casearia\s+cooperativa", r"\bcoop\.?\s?v[ao]l?\b\.?(\s+agricola)?", r"\bcoop\.?(erativa)?\s+agricola(\s*a\s*r\.?\s*l\.?)?",
    r"\bs0c\b\.?", r"\b(s\.?c\.?a\.?r\.?l|scarl|scrl|s\.c\.a)\b\.?", r"\bs\.?r\.?l\.?c\.?r\b\.?", r"\ba\.?\s?r\.?\s?l\b\.?",
    r"\bin sigla\b.*$", r"\bsociet\S*\s*$", r"\bcooperativ[ao]\s*$", r"\bsociet\S*\s+(agricola|semplice)\b",
    r"\bcoo\.?\s?va\b(\s+agricola)?", r"\b(societ\S*\s+)?consortile\b.*$", r"\br\.?\s?l\b\.?$", r"\bunipersonale\b",
    r"\s+(di|e|dei)$", r"\bsiglabile\b.*$", r"\bsr\b\.?$", r"\bper azioni\b",
]
VORM = [
    r"\bexploitation agricole a responsabilite limitee\b", r"\bgroupement agricole d'exploitation en commun\b", r"\bsoci[eé]t[eé] coop(\.|[eé]rative)?\b\s*$",
    r"\bs\.?\s?n\.?\s?c\.?(?=\s|$|,)",
    r"\bs\.?\s?a\.?\s?s\.?(?=\s|$|,)", r"\bs\.?\s?r\.?\s?l\.?\s?s?\.?(?=\s|$|,)", r"\bs\.?\s?p\.?\s?a\.?(?=\s|$|,)",
    r"\bs\.?\s?s\.?\s?a?\.?(?=\s|$|,)", r"\bs\.\s?a\.?(?=\s|$|,)", r"\bs\.?\s?l\.?\s?u?\.?(?=\s|$|,)", r"\bs\.?\s?coop\.?",
    r"\bsociedad (cooperativa|limitada|anonima)( limitada)?", r"\bsat( n?º?\s?\d+)?(?=\s|$|,)",
    r"\bsociedade unipessoal", r"\bunipessoal", r"\blda\.?(?=\s|$|,)", r"\bu?crl\b",
    r"\b(sarl|s\.a\.r\.l\.|eurl|sasu|sas|scea|earl|gaec|scaf|sca|sica|snc|gie|scop)\b",
    r"\breg(istrierte)?\.?\s*genossenschaft( mit beschr\w*\s*haft\w*)?", r"\bgenossenschaft mit beschr\w*( ha\w*)?",
    r"\bgesellschaft m\.?\s?b\.?\s?h\.?", r"\bgmbh(\s*&\s*co\.?\s*(kg|og))?", r"\bges\.?\s?m\.?\s?b\.?\s?h\.?", r"\bgesmbh",
    r"\bse\s*&\s*co\.?\s*kg", r"\b(kg|og|eg|egen|e\.g\.|mbh)\b", r"\bag\b(?!r)",
    r"\b(ltd|limited|t/a)\b\.?", r"\b(ab|aps|a/s|amba|a\.m\.b\.a\.?|i/s|ivs|ek\.? ?f(or|ör)\.?)(?=\s|$|,)",
    r"\b(oy|oyj|ou|osauhing|as|sia|uab|mb|ab)\b(?!-)", r"\bj?\.?d\.o\.o\b\.?", r"\bd\.d\b\.?", r"\bspol\.? s\s?\.?\s?r\s?\.?\s?o\b\.?",
    r"\bs\.r\.o\b\.?", r"\ba\.s\b\.?", r"\bkft\b\.?", r"\bzrt\b\.?", r"\b(sp\.?\s?)?z\s?o\.?\s?o\b\.?", r"\bs\.?j\.(?=\s|$)",
    r"\s+vl\.\s.*$", r"\s+Co\.?$", r"^cb\s+", r"\bs\.?l\.?l\.?(?=\s|$|,)", r"\s+s\.?a\.?u?\.?$", r"\b(s\.c|c\.b|e\.s\.p\.j|e\.a\.r\.s?)\b\.?", r"\bsp[oó][lł]ka jawna\b", r"\bs\.\s?p\b\.?(?=\s|$|,)",
    r"\b(eood|ood|ad)\b", r"\b(i\.k\.e|o\.e|e\.e|a\.e|e\.p\.e|m\.i\.k\.e|a\.v\.e\.e|a\.v)\b\.?",
    r"\b(ike|epe|mike|avee|monoprosopi|oe|ee|ae)(?=\s|$|,)", r"\bo[uü]\b", r"\bosa[uü]hing\b",
    r"\b(single member private company)", r"\b(bvba|nv|cvba|sprl|scrl|srl|vof)\b", r"\bs\.?\s?à\s?r\.?\s?l\.?",
    r"\bspolka (z ograniczona odpowiedzialnoscia|jawna|komandytowa)",
]
VORM_BUITEN = [  # buiten de EU
    r"\b(inc|llc|l\.l\.c|corp|corporation|incorporated|pty|plc|ehf|ulc|s\.e\.c|lt[eé]e|limit[eé]e|holdings)\b\.?",
    r"\bl\.\s?p\b\.?", r"\s+(sa|da|ans|ba)$",
]

KLEIN = set('de del dela della delle dei degli dal dalla dallo di da do dos das du des la le les lo el et e y en sur aux au a à '
            'und am im an der die das von vom zum zur zu in i och og ja na w z al alla alle ai van het op bij of the and'.split())
LIDWOORD = {'ES': {'el', 'la', 'los', 'las'}, 'IT': {'il', 'la', 'lo', 'le', 'i'}, 'PT': {'o', 'a', 'os', 'as'}}
VOORZETSEL = {'de', 'del', 'di', 'da', 'do', 'dos', 'das', 'della', 'delle', 'dei', 'dal', 'dalla', 'a', 'al', 'in', 'en', 'con', 'y', 'e'}
ACCENT_ES = {'queseria': 'quesería', 'queserias': 'queserías', 'lacteos': 'lácteos', 'lacticinios': 'lacticínios',
             'tradicion': 'tradición', 'artesania': 'artesanía', 'fabrica': 'fábrica', 'leon': 'león', 'fundacion': 'fundación'}
ACCENT_IT = {'societa': 'società', 'bonta': 'bontà', 'qualita': 'qualità', 'citta': 'città'}
ACCENT = {'fromagere': 'fromagère', 'fruitiere': 'fruitière', 'fruitieres': 'fruitières', 'chevrerie': 'chèvrerie',
          'cooperative': 'coopérative', 'societe': 'société', 'paturages': 'pâturages', 'cremerie': 'crèmerie', 'pres': 'prés',
          'fromageres': 'fromagères', 'laitiere': 'laitière', 'abbaye': 'abbaye', 'comte': 'comté', 'tete': 'tête',
          'chateau': 'château', 'foret': 'forêt', 'eglise': 'église', 'pere': 'père', 'mere': 'mère', 'freres': 'frères',
          'vallee': 'vallée',
          'vallees': 'vallées', 'dauphine': 'dauphiné', 'glieres': 'glières', 'boite': 'boîte', 'manege': 'manège',
          'coeur': 'cœur', 'elevage': 'élevage', 'eleveurs': 'éleveurs', 'specialites': 'spécialités', 'fermiere': 'fermière',
          'fermieres': 'fermières', 'chevre': 'chèvre', 'chevres': 'chèvres', 'creme': 'crème', 'ecole': 'école', 'etoile': 'étoile',
          'heritage': 'héritage', 'qualite': 'qualité', 'riviere': 'rivière', 'pyrenees': 'Pyrénées', 'bearn': 'Béarn',
          'ardeche': 'Ardèche', 'drome': 'Drôme', 'lozere': 'Lozère', 'herault': 'Hérault', 'isere': 'Isère', 'pre': 'pré',
          'cote': 'côte', 'cotes': 'côtes', 'perigord': 'Périgord', 'leman': 'Léman', 'meteil': 'méteil', 'grange': 'grange',
          'freres': 'frères', 'reunis': 'réunis', 'delices': 'délices', 'terroir': 'terroir', 'metairie': 'métairie', 'genepi': 'génépi'}


def titel(s, cc):
    """Hoofdletters terug naar gewone schrijfwijze, maar alleen als de naam (bijna) helemaal in kapitalen staat."""
    letters = [c for c in s if c.isalpha()]
    if letters and sum(c.islower() for c in letters) / len(letters) > 0.97 and len(letters) > 6:
        s = s.upper()  # 'les fromagers de saint omer' → net zo behandelen als kapitalen
    if not letters or sum(c.isupper() for c in s if c.isalpha()) / len(letters) < 0.75:
        # 'Fromagerie Vincent COUNASSE' → 'Fromagerie Vincent Counasse'; korte afkortingen blijven staan.
        return ' '.join(cap(w, cc) if len(w) >= 4 and w.isupper() and re.search(r'[AEIOUYÀ-Ý]', w) else w for w in s.split(' '))
    out = []
    woorden = s.split(' ')
    for i, w in enumerate(woorden):
        lw = w.lower()
        # 'Quesos El Villar', maar 'Quesería de la Sierra'
        if i and lw in LIDWOORD.get(cc, ()) and woorden[i - 1].lower() not in VOORZETSEL:
            out.append(cap(w, cc)); continue
        if i and lw in KLEIN and not (len(lw) == 1 and '&' in woorden[i - 1:i + 2]):  # 'A & A Formaggi'
            out.append(lw); continue
        m = re.match(r"^([ldLD]['’])(.+)$", w)
        if m and cc in ('FR', 'BE', 'LU', 'IT'):
            out.append((m.group(1).lower() if i else m.group(1)[0].upper() + "'") + cap(m.group(2), cc)); continue
        out.append(cap(w, cc))
    return ' '.join(out)


ELISIE = {'d', 'l', 'dell', 'dall', 'nell', 'sull', 'all', 'un', 'qu'}


def cap(w, cc):
    if any(ch.isdigit() for ch in w) or (len(w) <= 4 and not re.search(r'[aeiouyAEIOUYÀ-ÿ]', w)):
        return w
    if "'" in w.strip("'"):  # "DELL'EMILIA" → "dell'Emilia", "SANT'ANGELO" → "Sant'Angelo"
        voor, na = w.split("'", 1)
        return (voor.lower() if voor.lower() in ELISIE else cap(voor, cc)) + "'" + cap(na, cc)
    parts = re.split(r'([-/.])', w)
    res = []
    for p in parts:
        lp = p.lower()
        tabel = ACCENT if cc in ('FR', 'BE', 'LU') else ACCENT_ES if cc in ('ES', 'PT') else ACCENT_IT if cc == 'IT' else {}
        if lp in tabel:
            lp = tabel[lp]
        res.append(lp[:1].upper() + lp[1:] if lp else lp)
    return ''.join(res)


GRIEKS = str.maketrans('ΑΒΕΗΙΚΜΝΟΡΤΥΧΖΪ', 'ABEHIKMNOPTYXZI')


def zonder_vorm(s, cc):
    if cc == 'IT':
        s = re.sub(r'\b(F\.LLI|FLLI)\b\.?', 'Fratelli', s, flags=re.I)
        s = re.sub(r'(S\.N\.C|S\.A\.S|S\.R\.L)\.(?=\S)', r'\1. ', s, flags=re.I)  # 'S.N.C.DI EZIO'
        s = re.sub(r'\.(?=[A-Za-z]{3})', '. ', s)  # 'Soc.Agr.Coop'
        s = re.sub(r'\bsoc\.\s?le\b', 'Sociale', s, flags=re.I)
        s = re.sub(r'\bcoop\.\s?v([ao]l?)\b', r'coopv\1', s, flags=re.I)
    for v in VORM + VORM:  # twee keer: 'Knockanore Farmhouse Cheese Co Ltd' → na 'Ltd' staat 'Co' achteraan
        s = re.sub(v, ' ', s, flags=re.I)
    if cc == 'IT':
        for v in VORM_IT:
            s = re.sub(v, ' ', s, flags=re.I)
    if cc not in EU:
        for v in VORM_BUITEN:
            s = re.sub(v, ' ', s, flags=re.I)
    return re.sub(r'\s+', ' ', s).strip(" ,.-&'")


def opschonen(naam, cc, kaas, plaats):
    s = re.sub(r'(?<![A-Za-z])`([^`]+)`(?![A-Za-z])', r'"\1"', naam)  # `CASEUS` als aanhalingstekens, D`AVANZO niet
    s = s.replace('`', "'").replace('’', "'").replace('à€', 'à').replace(' ', ' ').replace('�', '')
    if cc in ('GR', 'CY') and sum('a' <= c.lower() <= 'z' for c in s) > len(s) / 2:
        s = s.translate(GRIEKS)
    s = re.sub(r'\b(nosilec|nosilka)? ?dopolnilnej? dejavnosti? na kmetiji\b', ' ', s, flags=re.I)
    s = re.sub(r'\b(nosilec|nosilka) dopolnilne dejavnosti\b', ' ', s, flags=re.I)
    merk = re.findall(r'["“”„«]([^"“”„«»]{3,})["“”»]', s)
    q = [d for d in merk if re.search(kaas, fold(d))]
    if q:
        s = q[0]
    s = re.sub(r'["“”„«»]', ' ', s)
    s = re.sub(r'^\d+/\d{4}\s*-\s*', '', s)  # Spaanse dossiernummers
    s = re.sub(r'\s*-\s*[A-Z]\d{8}\s*$', '', s)  # Spaanse CIF
    s = re.sub(r'\s+', ' ', s).strip()
    s = re.sub(r'\b(A/S|I/S|ApS|a\.?m\.?b\.?a\.?)(?=\s|$|,)', ' ', s, flags=re.I)  # vóór het splitsen op '/'
    # 'Jan Jansen T/A Gubbeen Cheese', 'Babler Inc d/b/a Cascade Cheese Co.' → het handelsdeel
    handel = r'\bT/A\b' if cc in EU else r'\b(?:T/A|d/b/a|dba)\b'
    if re.search(handel, s, re.I):
        s = re.split(handel, s, flags=re.I)[-1]
    if cc == 'NO':  # 'TINE SA AVD BERGEN' (afdeling), 'Strandli Gårdsysteri v/ Siri og Tor' (eigenaars)
        s = re.sub(r'\s+(avd\.?|v/)\s*.*$', '', s, flags=re.I)
    # Delen gescheiden door ' - ', ' / ', ', ' of tussen haakjes: kies het deel met het kaaswoord.
    s = re.sub(r'\(([^)]*)\)', lambda m: ' - ' + m.group(1) + ' - ', s)
    delen = [d.strip(' ,.-') for d in re.split(r'\s+[-–/]\s+|\s*/\s*|,\s+|\s+-{2,}\s*', s) if d.strip(' ,.-')]
    met = [d for d in delen if re.search(kaas, fold(d))]
    s = met[0] if met else delen[0] if delen else s
    # 'Markéta Palánová - Sýrárna' of 'Salaš, Jozef Zvara - Zlatý Vŕšok': alleen het kaaswoord zegt te weinig.
    if met and not onderscheidend(zonder_vorm(s, cc), kaas):
        rest = [z for z in (zonder_vorm(d, cc) for d in delen if d != s) if onderscheidend(z, kaas)]
        if rest:
            s = f'{s} {rest[-1]}'
    if cc == 'FR':
        s = fruitiere(s, plaats)
    s = zonder_vorm(s, cc)
    if ' - ' in s:  # 'AFI PISKILIDI-S. PATSIKAS O.E- TYROKOMIKI KLEISOURAS': het streepje stond eerst tegen de rechtsvorm
        stuk = [d for d in s.split(' - ') if re.search(kaas, fold(d))]
        if stuk and onderscheidend(stuk[0], kaas):
            s = stuk[0]
    s = re.sub(r'\b(F\.LLI|FLLI)\b\.?', 'Fratelli', s, flags=re.I)
    s = re.sub(r'\s*[&+]\s*(C\.?|F\.?|CIA\.?|CO\.?|SONS?|FILS|ZONEN|FIGLI|SIA)\s*$', '', s, flags=re.I)
    s = re.sub(r'\s+(E|Y)\s+C\.?\s*$', '', s, flags=re.I)
    s = re.sub(r'\s+', ' ', s).strip(" ,.-&'")
    if cc == 'IT':
        s = re.sub(r'^Ditta\s+', '', s, flags=re.I)
        # 'Caseificio La Baita di Rossi Mario' → 'Caseificio La Baita'; 'Latteria Sociale di Chiuro' blijft.
        m = re.match(r'^(.*\S)\s+DI\s+(.+)$', s, re.I)
        if m and eigenaar(m.group(2), plaats, m.group(1)) and onderscheidend(m.group(1), kaas):
            s = re.sub(r'\s+(di|dei|e)$', '', m.group(1), flags=re.I)
        # 'Caseificio Leone dei Fratelli Leone Paolo e Antonio', 'Latteria Mortaretta Fratelli Ballesini Nedo e Alessandro'
        m = re.match(r'^(.*\S)\s+(?:dei\s+|di\s+)?Fratelli\s+\S+.*$', s, re.I)
        if m and onderscheidend(m.group(1), kaas) and re.search(kaas, fold(m.group(1))):
            s = re.sub(r'\s+(di|dei)$', '', m.group(1), flags=re.I)
    if cc in ('FR', 'BE', 'LU'):
        s = re.sub(r'^(?:(?:de|du|des|reconnu)\s+(?:la\s+|l\')?)+(?=\S)', '', s, flags=re.I)  # rest van 'SCEA DE LA CHEVRERIE'
    if len(s.split()) > 6 and merk:  # 'Zakład Wytwórczy Serów "Batost Pol" Barbara Kania ...' → de merknaam
        s = merk[0].strip()
    s = titel(s, cc)
    if cc in ('FR', 'BE', 'LU'):
        s = re.sub(r"\b([DdLl]) (?=[AEIOUYÉÈÂÎÔaeiouyéèâîô])", lambda m: m.group(1) + "'", s)  # 'Fromagerie D Orval'
        s = re.sub(r"(?<=\s)[Dd]'(?=\S)", "d'", s)
        s = re.sub(r'(?<=\S )a(?= \S)', 'à', s)  # 'La Boite a Fromages' → 'à'
        s = re.sub(r'^(Soc|Ste)\.? (?=Fromag|Coop|Industr|Affin)', 'Société ', s)
        s = re.sub(r'\bST\b', 'St', s)
        s = re.sub(r"'T\b", "'t", s)  # 'Kaasboerderij 't Leenhof'
        s = re.sub(r"([Cc])'H\b", r"\1'h", s)  # Bretons: 'Krec'h'
        s = re.sub(r'^Coop\.?\s*Fromag(è|e)re', 'Coopérative fromagère', s)
        s = re.sub(r'^À Comté', 'à Comté', s)
    # Schrijfwijze van de plaats overnemen als die in de naam staat ('CLECY' → 'Clécy').
    if plaats:
        p = re.sub(r'\s*\(.*\)$', '', plaats).split('/')[0].strip()
        if len(p) > 3 and len(fold(s)) == len(s):
            pat = r'\b' + r'[\s-]'.join(re.escape(w) for w in fold(p).replace('-', ' ').split()) + r'\b'
            m = re.search(pat, fold(s))
            if m:
                s = s[:m.start()] + p + s[m.end():]
    s = re.sub(r'\s+', ' ', s).strip(" ,.-&'")
    if cc not in EU:
        s = re.sub(r'\s+Co$', ' Company', s)  # 'Swaledale Cheese Co Ltd': na 'Ltd' staat 'Co' achteraan
    if s and not onderscheidend(s, kaas) and plaats:
        s = f'{s} {plaats}'
    return s[:1].upper() + s[1:] if s else s


COOP_FR = {'soc', 'societe', 'ste', 'sca', 'scaf', 'coop', 'cooperative', 'agric', 'agricole', 'agri', 'agr', 'ag', 'de', 'fromag', 'from',
           'fromagere', 'fromagerie', 'fromage', 'fruit', 'fruitiere', 'la', 'a'}


def fruitiere(s, plaats):
    """Franse coöperaties: 'SOC COOP AGRIC FROMAG FRUIT. BOUJAILLES' → 'Fruitière de Boujailles'."""
    s = re.sub(r'^S\.?C\.?A\.?(F\.?)?\s', lambda m: 'SCAF ' if m.group(1) else 'SCA ', s, flags=re.I)
    s = re.sub(r'\.(?=[A-Za-z]{3})', '. ', s)  # 'COOP.FROMAGERIE'
    f = fold(s)
    if not ((re.match(r'^(soc(iete)?|ste|sca|scaf)\b', f) and re.search(r'\b(coop\w*|agric\w*|sca|scaf)\b', f))
            or re.match(r'^coop\.? agric', f)):
        return s
    woorden = s.split()
    kern = COOP_FR - {'de', 'la', 'a', 'du'}
    i, fruit = 0, False
    while i < len(woorden) and fold(woorden[i]).strip('.') in COOP_FR:
        w = fold(woorden[i]).strip('.')
        if w in ('de', 'la', 'a', 'du'):
            volgende = [fold(x).strip('.') for x in woorden[i + 1:] if fold(x).strip('.') not in ('de', 'la', 'a', 'du')]
            if not volgende or volgende[0] not in kern:
                break
        fruit = fruit or w.startswith('fruit')
        i += 1
    rest = ' '.join(woorden[i:])
    if not rest:
        if not plaats:
            return s
        return f"{'Fruitière' if 'fruit' in f else 'Coopérative fromagère'} {'d’' if re.match(r'^[aeiouyh]', fold(plaats)) else 'de '}{plaats}".replace('d’', "d'")
    rest = titel(rest, 'FR')
    if re.match(r'^fruitieres?\b', fold(rest)):  # 'FRUITIERES REUNIS'
        return rest
    rest = re.sub(r"^(De|Du|Des)(?=\s)", lambda m: m.group(1).lower(), rest)  # 'Fruitière de la Reverotte'
    woord = 'Fruitière' if fruit or 'fruit' in f else 'Coopérative fromagère'
    rf = fold(rest).replace('-', ' ')
    if re.match(r"^(du|de|des|d'|la|le|les|l'|a comte)\b", rf):
        lid = ''
    elif len(rf.split()) == 1 or (plaats and rf.startswith(fold(plaats).replace('-', ' '))):
        lid = "d'" if re.match(r'^[aeiouyh]', rf) else 'de '
    else:
        lid = ''
    rest = re.sub(r'^a comt[eé]\b', 'à Comté', rest, flags=re.I)
    return f'{woord} {lid}{rest}'


VOORNAMEN = set('''mario giuseppe giovanni antonio francesco luigi angelo vincenzo pietro salvatore carlo franco domenico bruno paolo
michele giorgio aldo sergio luciano roberto stefano andrea marco luca alessandro davide matteo simone fabio massimo maurizio
claudio gianni giancarlo riccardo raffaele nicola rocco cosimo emilio ennio enzo renzo sandro walter mauro daniele gabriele
christian cristian ciro gennaro pasquale carmine rosario gaetano saverio biagio lorenzo federico filippo tommaso alberto umberto
ugo osvaldo ermes graziano tiziano fedele erasmo vito leonardo donato oronzo giacomo agostino nunzio silvio elio dario ivan mirco
marcello nullo teodoro dino gino lino piero pier piergiorgio giampiero gianluca emanuele manuel giulio corrado ottavio arturo
alfredo remo romano sebastiano annunziata maria anna rosa lucia angela giovanna teresa carmela francesca paola laura sonia irina
eugenia beatrice cristina marilena erminia caterina elena silvana daniela claudia barbara monica simona valentina roberta patrizia
antonella giuseppina concetta immacolata assunta filomena raffaella michela luisa graziella nadia rita gabriella loredana emma
giulia alessandra federica chiara sara martina elisa ilaria silvia marta lorena mara debora ornella fiorella gianna pina lina
lucio livio amedeo attilio bernardo cesare costantino enrico ezio fausto felice ferdinando fernando gerardo guido ignazio italo
marino mattia nazario nello orazio primo raimondo renato rino rodolfo sabino samuele severino tullio valerio vittorio pierluigi
gianfranco giampaolo gianpaolo pierpaolo ernesto alessio diego jacopo lucio piergiorgio pierino natale nicolo ruggero sante
santo vitantonio cataldo domenica leonarda angelica grazia nicoletta rosaria vincenza lucrezia mariangela marianna elisabetta adriana
'''.split())


def eigenaar(deel, plaats, voor=''):
    """Is het deel na 'di' de naam van de eigenaar(s), en geen plaats?"""
    f = fold(deel)
    if plaats and (f in fold(plaats) or fold(plaats) in f):
        return False
    w = re.findall(r'[a-z]+', f)
    if not w:
        return False
    if re.search(r'[&,]|\be c\b|\bfratelli\b|\bf\.lli\b|\beredi\b', f) or any(x in VOORNAMEN for x in w) or len(w) >= 4:
        return True
    if w[0] in fold(voor) or re.search(r'\b[a-z]$', f):  # 'Caseificio Amatruda di Amatruda Damiano', 'di Iemmi M'
        return True
    # twee woorden zonder plaatsvoorvoegsel: achternaam en voornaam
    return len(w) == 2 and not re.match(r'^(san|santa|santo|sant|villa|castel|castello|monte|borgo|ponte|rocca|casal|torre|pieve|val|valle|bagno|porto|colle|poggio|isola|ca|campo|riva|lago|alta|bassa|nuova|nuovo|piano|mezzo)$', w[0])


ALGEMEEN = set('caseificio latteria sociale turnaria cooperativa agricola azienda societa tradizionale artigianale antica fattoria '
               'formaggi formaggio prodotti caseari casearia industria della del dei di la il lo le e fromagerie fromagere fromages '
               'fromage fromager fromagers chevrerie fruitiere cooperative queseria quesos queso artesana artesanal artesanos '
               'artesanais queijaria queijos queijo queijeira prod com syrarna syru syry vyrobna malovyrobna mala parene sirarna '
               'sirarstvo sirana sirevi salas syraren kaserei sennerei kase dorfkaserei hofkaserei juustola juusto juust ost osteri '
               'ysteri gardsmejeri cheese cheeses farmhouse company traditional artisan tyrokomeio tyrokomika tyrokomiki '
               'tyrokomikes proionta paradosiaka paradosiako mandra serowarnia sery serow spolka serowarska zaklad wytworczy '
               'kaasmakerij kaasboerderij the of and a do da das dos du des trgovina vzreja drobnice in mlekarstvo druzinska '
               'kmetija eko ekoloska bryndziaren lda tyrokomio tyrokomia tyrokomeia tyrokomeion tyrokomiko tyrokomikes '
               'tirokomika affineur affineurs affinage caves cave societe sociale'.split())


def onderscheidend(s, kaas):
    f = fold(s)
    # '3A Formaggi', 'D & D', 'Pe.Ra. Formaggi' zijn merknamen, ook al zijn de woorden kort.
    if re.search(r'\b(?=[a-z]*\d)[a-z0-9]{2,}\b|\b[a-z] ?& ?[a-z]\b|\b[a-z]{2,3}\.[a-z]{2,3}\b', f):
        return True
    return any(w not in ALGEMEEN and len(w) > 2 for w in re.findall(r'[a-z0-9]+', f))


# Regio: per land het niveau dat voor kaas het meest zegt, met de Nederlandse naam waar die gangbaar is.
REGIO = {
    # België: provincies
    'BE-VAN': 'Antwerpen', 'BE-VLI': 'Limburg', 'BE-VOV': 'Oost-Vlaanderen', 'BE-VWV': 'West-Vlaanderen',
    'BE-VBR': 'Vlaams-Brabant', 'BE-WBR': 'Waals-Brabant', 'BE-WHT': 'Henegouwen', 'BE-WLG': 'Luik', 'BE-WLX': 'Luxemburg',
    'BE-WNA': 'Namen', 'BE-BRU': 'Brussel',
    # Frankrijk
    'FR-ARA': 'Auvergne-Rhône-Alpes', 'FR-BFC': 'Bourgogne-Franche-Comté', 'FR-BRE': 'Bretagne', 'FR-CVL': 'Centre-Val de Loire',
    'FR-COR': 'Corsica', 'FR-GES': 'Grand Est', 'FR-HDF': 'Hauts-de-France', 'FR-IDF': 'Île-de-France', 'FR-NOR': 'Normandië',
    'FR-NAQ': 'Nouvelle-Aquitaine', 'FR-OCC': 'Occitanie', 'FR-PDL': 'Pays de la Loire', 'FR-R': 'Pays de la Loire',
    'FR-PAC': "Provence-Alpes-Côte d'Azur",
    # Italië
    'IT-21': 'Piëmont', 'IT-23': "Valle d'Aosta", 'IT-25': 'Lombardije', 'IT-32': 'Trentino-Zuid-Tirol', 'IT-34': 'Veneto',
    'IT-36': 'Friuli-Venezia Giulia', 'IT-42': 'Ligurië', 'IT-45': 'Emilia-Romagna', 'IT-52': 'Toscane', 'IT-55': 'Umbrië',
    'IT-57': 'Marche', 'IT-62': 'Lazio', 'IT-65': 'Abruzzen', 'IT-67': 'Molise', 'IT-72': 'Campanië', 'IT-75': 'Apulië',
    'IT-77': 'Basilicata', 'IT-78': 'Calabrië', 'IT-82': 'Sicilië', 'IT-88': 'Sardinië',
    # Spanje
    'ES-AN': 'Andalusië', 'ES-AR': 'Aragón', 'ES-AS': 'Asturië', 'ES-CB': 'Cantabrië', 'ES-CL': 'Castilië en León',
    'ES-CM': 'Castilië-La Mancha', 'ES-CN': 'Canarische Eilanden', 'ES-CT': 'Catalonië', 'ES-EX': 'Extremadura',
    'ES-GA': 'Galicië', 'ES-IB': 'Balearen', 'ES-MC': 'Murcia', 'ES-MD': 'Madrid', 'ES-NC': 'Navarra', 'ES-PV': 'Baskenland',
    'ES-RI': 'La Rioja', 'ES-VC': 'Valencia',
    # Duitsland en Oostenrijk
    'DE-BW': 'Baden-Württemberg', 'DE-BY': 'Beieren', 'DE-BE': 'Berlijn', 'DE-BB': 'Brandenburg', 'DE-HB': 'Bremen',
    'DE-HH': 'Hamburg', 'DE-HE': 'Hessen', 'DE-MV': 'Mecklenburg-Voor-Pommeren', 'DE-NI': 'Nedersaksen',
    'DE-NW': 'Noordrijn-Westfalen', 'DE-RP': 'Rijnland-Palts', 'DE-SL': 'Saarland', 'DE-SN': 'Saksen', 'DE-ST': 'Saksen-Anhalt',
    'DE-SH': 'Sleeswijk-Holstein', 'DE-TH': 'Thüringen',
    'AT-1': 'Burgenland', 'AT-2': 'Karinthië', 'AT-3': 'Neder-Oostenrijk', 'AT-4': 'Opper-Oostenrijk', 'AT-5': 'Salzburg',
    'AT-6': 'Stiermarken', 'AT-7': 'Tirol', 'AT-8': 'Vorarlberg', 'AT-9': 'Wenen',
    # Griekenland: regio's (ook via de regionale eenheden die TRACES soms als hoogste niveau geeft)
    'GR-A': 'Oost-Macedonië en Thracië', 'GR-B': 'Centraal-Macedonië', 'GR-C': 'West-Macedonië', 'GR-D': 'Epirus',
    'GR-E': 'Thessalië', 'GR-F': 'Ionische Eilanden', 'GR-G': 'West-Griekenland', 'GR-H': 'Centraal-Griekenland',
    'GR-I': 'Attika', 'GR-J': 'Peloponnesos', 'GR-K': 'Noord-Egeïsche Eilanden', 'GR-L': 'Zuid-Egeïsche Eilanden', 'GR-M': 'Kreta',
    'GR-01': 'West-Griekenland', 'GR-13': 'West-Griekenland', 'GR-14': 'West-Griekenland', 'GR-11': 'Peloponnesos',
    'GR-12': 'Peloponnesos', 'GR-15': 'Peloponnesos', 'GR-16': 'Peloponnesos', 'GR-17': 'Peloponnesos',
    # Polen
    'PL-DS': 'Neder-Silezië', 'PL-KP': 'Koejavië-Pommeren', 'PL-LB': 'Lubusz', 'PL-LD': 'Łódź', 'PL-LU': 'Lublin',
    'PL-MA': 'Klein-Polen', 'PL-MZ': 'Mazovië', 'PL-OP': 'Opole', 'PL-PD': 'Podlachië', 'PL-PK': 'Subkarpaten',
    'PL-PM': 'Pommeren', 'PL-SK': 'Święty Krzyż', 'PL-SL': 'Silezië', 'PL-WN': 'Ermland-Mazurië', 'PL-WP': 'Groot-Polen',
    'PL-ZP': 'West-Pommeren',
    # Tsjechië
    'CZ-10': 'Praag', 'CZ-20': 'Midden-Bohemen', 'CZ-31': 'Zuid-Bohemen', 'CZ-32': 'Pilsen', 'CZ-41': 'Karlsbad',
    'CZ-42': 'Ústí nad Labem', 'CZ-51': 'Liberec', 'CZ-52': 'Hradec Králové', 'CZ-53': 'Pardubice', 'CZ-63': 'Vysočina',
    'CZ-64': 'Zuid-Moravië', 'CZ-71': 'Olomouc', 'CZ-72': 'Zlín', 'CZ-80': 'Moravië-Silezië',
    # Denemarken
    'DK-81': 'Noord-Jutland', 'DK-82': 'Midden-Jutland', 'DK-83': 'Zuid-Denemarken', 'DK-84': 'Hovedstaden', 'DK-85': 'Seeland',
    # Overige
    'HR-18': 'Istrië', 'HR-01': 'Zagreb', 'HR-21': 'Zagreb', 'CY-05': 'Pafos', 'PT-20': 'Azoren', 'PT-30': 'Madeira',
    'RO-B': 'Boekarest', 'BG-22': 'Sofia', 'BG-23': 'Sofia', 'SE-W': 'Dalarna', 'FI-01': 'Åland',
    # Buiten de EU
    'UA-07': 'Wolynië', 'UA-18': 'Zjytomyr', 'UA-53': 'Poltava', 'UA-71': 'Tsjerkasy', 'UA-74': 'Tsjernihiv',
    'BA-SRP': 'Republika Srpska', 'BA-BIH': 'Federatie van Bosnië en Herzegovina', 'CH-VS': 'Wallis', 'CH-GE': 'Genève',
    'CH-ZH': 'Zürich', 'CH-GR': 'Graubünden', 'NO-09': 'Aust-Agder', 'NO-10': 'Vest-Agder',
    'AU-SA': 'Zuid-Australië', 'AU-NSW': 'Nieuw-Zuid-Wales', 'AU-TAS': 'Tasmanië', 'AU-WA': 'West-Australië',
    'CA-BC': 'Brits-Columbia', 'US-CA': 'Californië',
}
REGIO_NAAM = {  # zonder code in TRACES
    'Centro': 'Centro', 'Alentejo': 'Alentejo', 'Área Metropolitana de Lisboa': 'Lissabon', 'North': 'Noord-Portugal',
    'Algarve': 'Algarve', 'Azores': 'Azoren', 'Madeira': 'Madeira',
    'Savinja Statistical Region': 'Savinjska', 'Upper Carniola Statistical Region': 'Gorenjska', 'Mura Statistical Region': 'Pomurska',
    'Littoral–Inner Carniola Region': 'Primorsko-notranjska', 'Lower Sava Statistical Region': 'Posavska',
    'Central Sava Statistical Region': 'Zasavska',
    'Peloponnese, West Greece and Ionian Sea': None, 'Thessaly - Central Greece': None, 'Attica': 'Attika',
    'Macedonia - Thrace': None, 'Crete': 'Kreta', 'Luxembourg': None, 'Metropolitan France': None,
    'Valais/Wallis': 'Wallis', 'East Agder': 'Aust-Agder', 'West Agder': 'Vest-Agder', 'Capital Region': 'Reykjavík',
    'Southern Region': 'Zuid-IJsland', 'Western Region': 'West-IJsland', 'Northwestern Region': 'Noordwest-IJsland',
    'Northeastern Region': 'Noordoost-IJsland', 'Eastern Region': 'Oost-IJsland',
}
# Verenigd Koninkrijk: het graafschap, zoals bij Ierland. Steden en bestuursgebieden onder hun graafschap; waar TRACES
# alleen de Engelse regio geeft, die regio.
GRAAFSCHAP = {
    'City of Bristol': 'Bristol', 'West Midlands Combined Authority': 'West Midlands', 'Cheshire East': 'Cheshire',
    'Cheshire West and Chester': 'Cheshire', 'Bath and North East Somerset': 'Somerset', 'City of Edinburgh': 'Edinburgh',
    'Blackburn with Darwen': 'Lancashire', 'Telford and Wrekin': 'Shropshire', 'Brighton and Hove': 'East Sussex',
    'Nottingham': 'Nottinghamshire', 'Bedford': 'Bedfordshire', 'Swindon': 'Wiltshire', 'Reading': 'Berkshire',
    'South Gloucestershire': 'Gloucestershire', 'London': 'Londen', 'Greater London': 'Londen', 'Orkney Islands': 'Orkney',
    'Yorkshire and the Humber': 'Yorkshire', 'North East England': 'Noordoost-Engeland', 'North West England': 'Noordwest-Engeland',
    'South West England': 'Zuidwest-Engeland', 'South East': 'Zuidoost-Engeland', 'East of England': 'Oost-Engeland',
    'England': 'Engeland', 'Scotland': 'Schotland', 'Northern Ireland': 'Noord-Ierland',
}
FI = {'South Ostrobothnia': 'Etelä-Pohjanmaa', 'Northern Ostrobothnia': 'Pohjois-Pohjanmaa', 'Finland Proper': 'Varsinais-Suomi',
      'Northern Savonia': 'Pohjois-Savo', 'Central Finland': 'Keski-Suomi', 'Tavastia Proper': 'Kanta-Häme',
      'North Karelia': 'Pohjois-Karjala', 'Ostrobothnia': 'Pohjanmaa', 'Lapland': 'Lapland', 'Southern Savonia': 'Etelä-Savo',
      'South Karelia': 'Etelä-Karjala', 'Keski-Pohjanmaa': 'Keski-Pohjanmaa'}


def regio(r, cc):
    paren = [(n, k) for n, k in zip(r['regio'], r['regiocode'])]
    if cc == 'IE':  # graafschap, zoals de Ierse makers die er al stonden
        for n, k in paren:
            if n and n.startswith('County '):
                return n[7:]
    if cc in ('GB', 'XI'):
        for n, k in paren:
            if n and n.startswith('County '):
                return n[7:]
        if cc == 'XI' and re.match(r'^County ', r.get('plaats') or ''):
            return r['plaats'][7:]
        return GRAAFSCHAP.get(paren[0][0], paren[0][0]) if paren else None
    if cc == 'BE':
        for n, k in paren:
            if k and re.match(r'BE-(V|W)\w\w$|BE-BRU', k) and k in REGIO:
                return REGIO[k]
    if cc == 'IT':
        for n, k in paren:
            if k and re.match(r'IT-\d\d$', k):
                return REGIO.get(k, n)
    if cc == 'GR':
        for n, k in reversed(paren):
            if k and re.match(r'GR-[A-M]$', k):
                return REGIO[k]
        for n, k in paren:
            if k in REGIO:
                return REGIO[k]
        return None
    gecodeerd = [(n, k) for n, k in paren if k]
    if gecodeerd:
        n, k = gecodeerd[-1]
        if k in REGIO:
            return REGIO[k]
    elif paren:
        n, k = paren[-1]
    else:
        return None
    if n in REGIO_NAAM:
        return REGIO_NAAM[n]
    if cc == 'FI':
        return FI.get(n, n)
    if cc == 'EE':
        return re.sub(r' maakond$', 'maa', n)
    n = re.sub(r'^(Region of |City of |Capital City of )', '', n)
    n = re.sub(r'( County| Voivodeship| Region| Statistical Region| megye|-City)$', '', n)
    return n


EXONIEM = {'Munich': 'München', 'Ghent': 'Gent', 'Antwerp': 'Antwerpen', 'Brussels': 'Brussel', 'Athens': 'Athene',
           'Milan': 'Milaan', 'Turin': 'Turijn', 'Naples': 'Napels', 'Venice': 'Venetië', 'Rome': 'Rome', 'Lisbon': 'Lissabon',
           'Vienna': 'Wenen', 'Cologne': 'Keulen', 'Prague': 'Praag', 'Warsaw': 'Warschau', 'Bucharest': 'Boekarest',
           'Florence': 'Florence', 'Genoa': 'Genua', 'Nicosia': 'Nicosia', 'Copenhagen': 'Kopenhagen', 'Seville': 'Sevilla',
           'Gothenburg': 'Göteborg', 'Thessaloniki': 'Thessaloniki', 'Heraklion': 'Heraklion', 'London': 'Londen'}
LATIJN = {'CH', 'NO', 'IS', 'LI', 'GB', 'XI', 'US', 'CA', 'AU', 'NZ', 'UA', 'BA', 'GR', 'CY', 'BG', 'AT', 'BE', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'HR'}


def plaats(r, cc):
    p = (r.get('plaats') or '').strip()
    if not p:
        return None
    p = re.split(r',\s*', p)[0]
    p = re.sub(r'\s+[A-Z]\d{2}\s?[A-Z0-9]{4}$', '', p)  # Ierse Eircode
    if cc == 'IE' and re.match(r'^(Co\.?|County) ', p):  # 'Co. Cork': alleen het graafschap, dat al de regio is
        return None
    if cc in ('GB', 'XI'):  # 'Orkney Islands', 'Cheshire East', 'County Down': geen plaats maar het graafschap
        if p.startswith('London Borough of'):
            return 'Londen'
        if p in r['regio'] or p.startswith('County ') or GRAAFSCHAP.get(p) in r['regio'] + [regio(r, cc)]:
            return None
    if cc == 'CH':
        p = re.sub(r'\s+[A-Z]{2}$', '', p)  # 'Oberriet SG' → kantonsafkorting weg
    p = re.sub(r'\s*\((Kernort|.*Ortsteil.*)\)$', '', p)
    p = re.sub(r'^(Gemeinde|Marktgemeinde|Stadtgemeinde|Stadt|Statutarstadt) ', '', p)
    if '/' in p and cc == 'IT':  # Sardijnse tweetalige namen: 'Bonolva/Bonorva' → de Italiaanse
        p = p.split('/')[-1]
    w = p.split()
    if len(w) == 2 and w[0] == w[1]:  # 'Katerini Katerini'
        p = w[0]
    h = len(p) // 2
    if len(p) % 2 == 0 and p[:h] == p[h:]:  # 'Palas de ReiPalas de Rei'
        p = p[:h]
    if cc in LATIJN and re.search(r'[^\x00-ɏ\s\'’.-]', p):
        return None
    if p.isupper() and len(p) > 3:
        p = titel(p, cc)
    return EXONIEM.get(p, p)


BEDRIJF = (r'societe (fromagere|industrielle)|compagnie|cooperativ|coop\b|genossenschaft|\bandels|industri|lacteos|molkerei|milch|\bmilk\b|dairies|mleczar|mlekar|mlieka'
           r'|laiterie|lacticin|zuivel|meierei|mejeri\b|meieri|\bgroup|gruppo|groupe|werk\b|holding|corporacion')
BOER = (r'\bhoeve|\bferme|\bfarm(?!acia)|bauernhof|hofkas|\bhof\b|bergerie|chevrerie|kaasboerderij|agricol|agrituris|\bmalga'
        r'|\balpe?\b|\balm\b|granja|cortijo|quinta|\bgard|gardsmejeri|gardmejeri|\btila\b|tilajuust|kotijuust|\btalu|gospodarstw'
        r'|farma\b|\bfarma |salas\b|kmetij|fattoria|cascina|masseria|podere|tenuta|\bhaff\b|scheiferei|ovile|\bmas\b')
AFFINEUR = (r'affin|stagionat|\bcaves?\b|cuevas|kasekeller|ostelager|cheesemonger|kaashandel|kasehandel|reiferei|\bcave\b'
            r"|neal's yard dairy|courtyard dairy|fine cheese co|mellis chees")
FABRIEK = r'plant\b|factory|zavod|manufactur|industr|cooperativ|co-?op\b|association|creameries|\bbega\b|warrnambool|mjolkur'


def soort(schoon, orig, cc):
    f, o = fold(schoon), fold(orig)
    if re.search(AFFINEUR, f):
        return 'affineur'
    if cc not in EU and re.search(FABRIEK, f):
        return 'zuivelbedrijf'
    if re.search(BOER, f) or re.search(r'\b(gaec|earl|scea)\b', o):
        return 'boerderij'
    if re.search(BEDRIJF, f) or re.search(r'\bs\.?p\.?a\b', o):
        return 'zuivelbedrijf'
    return 'kaasmakerij'


def ruw(orig, cc):
    """De officiële naam zonder rechtsvorm, om vestigingen van één bedrijf te herkennen."""
    return sleutel(zonder_vorm(re.sub(r'^DITTA\s+', '', orig.strip(), flags=re.I), cc))


def sleutel(name):
    n = fold(name)
    n = re.sub(r'[^a-z0-9α-ωа-я]+', ' ', n)
    return re.sub(r'\s+', ' ', n).strip()


def main():
    uit, per_land, gezien = [], {}, {}
    for path in sorted(glob.glob(os.path.join(CACHE, '*.json'))):
        cc = os.path.basename(path)[:2]
        if cc == 'NL' or cc not in KAAS:
            continue
        rows = json.load(open(path))
        kaas = KAAS[cc]
        n = 0
        for r in rows:
            if 'PP' not in r['soort'] or r.get('vertrouwelijk'):
                continue
            orig = r['naam'] or ''
            if not re.search(kaas, fold(orig)) or re.search(UIT, fold(orig)):
                continue
            p = plaats(r, cc)
            if f'{cc}:{r["nr"]}' in NIET:
                continue
            naam = NAAM.get(f'{cc}:{r["nr"]}') or opschonen(orig, cc, kaas, p)
            if len(naam) < 3 or re.search(UIT, fold(naam)) or not onderscheidend(naam, kaas):
                continue
            k = (re.sub(r' (company|co)$', '', sleutel(naam)), cc)  # 'First Milk Cheese' = 'First Milk Cheese Company'
            if k in gezien:
                # Dezelfde naam op een andere plek is meestal een tweede vestiging (Fromageries Occitanes, Latteria Soresina).
                # In Italië staat de eigenaar in de officiële naam: verschilt die, dan is het een ander bedrijf
                # ('Caseificio Vittoria di Raffaele Marrandino' en '... di Renzullo Francesco'). Dat krijgt zijn plaats erbij.
                eerste_plaats, eerste_ruw = gezien[k]
                if cc != 'IT' or not p or p == eerste_plaats or fold(p) in fold(naam) or ruw(orig, cc) == eerste_ruw:
                    continue
                naam = f'{naam} ({p})'
                k = (re.sub(r' (company|co)$', '', sleutel(naam)), cc)
                if k in gezien:
                    continue
            gezien[k] = (p, ruw(orig, cc))
            m = {'name': naam, 'kind': soort(naam, orig, cc), 'place': p, 'region': regio(r, cc), 'country': LAND[cc], 'erk': r['nr']}
            uit.append({f: v for f, v in m.items() if v})
            n += 1
        per_land[LAND[cc]] = per_land.get(LAND[cc], 0) + n
    uit.sort(key=lambda m: (m['country'], sleutel(m['name'])))
    with open(OUT, 'w') as f:
        f.write('{\n"_uitleg": ' + json.dumps(
            'Kaasmakers uit de lijsten van erkende zuivelbedrijven (sectie IX, rauwe melk en zuivelproducten) zoals de EU-lidstaten, '
            'de EER-landen, Zwitserland en de landen die zuivel naar de EU mogen leveren ze in TRACES (Europese Commissie) publiceren; '
            'gekozen en opgeschoond met scripts/eu-makers.py. Alleen naam, woonplaats, regio en erkenningsnummer, geen adressen.', ensure_ascii=False) +
            ',\n"bron": ' + json.dumps(BRON) + ',\n"makers": [\n' +
            ',\n'.join('  ' + json.dumps(m, ensure_ascii=False, separators=(',', ':')) for m in uit) + '\n]\n}\n')
    for land, n in sorted(per_land.items(), key=lambda x: -x[1]):
        print(f'{land}: {n}')
    print('totaal', len(uit))


if __name__ == '__main__':
    main()
