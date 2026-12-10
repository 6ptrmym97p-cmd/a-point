"""Meer kazen uit Wikidata (CC0), bovenop src/data/catalog-wikidata.json.

De gewone Wikidata-lijst (scripts/update-wikidata-catalog.sh) neemt alleen kazen mee met een land van herkomst (P495)
én een Nederlandse of Engelse naam. Dit script haalt de rest: kazen waarvan we het land afleiden uit hun streek
(P131 -> P17), uit hun soort ("Italian cheese", "Asturian cheese") of uit de beschrijving ("fromage français"), met
een naam in de taal van dat land. Gerechten, bedrijven, smeltkaasmerken, algemene soorten ("geraspte kaas") en kazen
die al in de catalogus staan (ook onder een andere naam of als beschermde kaas) laten we weg.

    python3 scripts/build-wikidata-meer.py --ophalen   # Wikidata opnieuw bevragen -> scripts/data/wikidata-meer.json
    python3 scripts/build-wikidata-meer.py             # src/data/catalog-wikidata-meer.json opnieuw bouwen

Ids zijn wd-<Q-nummer>, net als in catalog-wikidata.json, dus links blijven werken als Wikidata verandert.
"""
import json, os, re, sys, time, unicodedata, urllib.parse, urllib.request
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = f'{ROOT}/scripts/data/wikidata-meer.json'
OUT = f'{ROOT}/src/data/catalog-wikidata-meer.json'
SPARQL = 'https://query.wikidata.org/sparql'
TALEN = ('nl en de fr it es pt ca gl eu oc pl cs sk sl hr sr bs sv da nb nn fi is hu ro tr el bg ru uk lt lv et ga cy '
         'mt sq mk hy ka az ja zh ko id ms').split()

# ---------------------------------------------------------------- handmatig nagekeken (Q-nummer -> ...)

# Wel een kaas-item, maar geen kaas om te proeven: algemene soorten, verzamelingen, merken van een fabrikant,
# hulpmiddelen en dubbelen die de automatische regels niet herkennen.
WEG = {
    # algemene soorten en verzamelingen
    'Q11579286', 'Q123187468', 'Q19341521', 'Q11604445', 'Q82550420', 'Q130752173', 'Q138710724', 'Q138710725',
    'Q68004581', 'Q122624863', 'Q134970557', 'Q134970556', 'Q134970558', 'Q16131633', 'Q5603491', 'Q1755140',
    'Q17006995', 'Q6383415', 'Q7234583', 'Q3088336', 'Q19284029', 'Q67992448', 'Q15875509', 'Q41713559',
    'Q65238489', 'Q10469856', 'Q115919940', 'Q31896174', 'Q12330380', 'Q94527984', 'Q3748116', 'Q28135696',
    'Q20678885', 'Q17010024', 'Q8027362', 'Q4117114', 'Q133974017', 'Q2829940', 'Q6094372', 'Q123160920',
    'Q3080065', 'Q3088315', 'Q3088320', 'Q19341080', 'Q10289216', 'Q12284060', 'Q27950582', 'Q27950567',
    'Q48995825', 'Q17003572', 'Q7231312', 'Q11696033', 'Q3111568', 'Q47472053', 'Q20672110', 'Q2934745',
    'Q131588653', 'Q20620506', 'Q136759954', 'Q3022124', 'Q11348844', 'Q3088354', 'Q3088307',
    # geen kaas: hulpmiddel, keurmerk, klooster, gerecht, proces, merk of bedrijf
    'Q2590385', 'Q7724204', 'Q14276981', 'Q2596034', 'Q91901758', 'Q140066456', 'Q6753073', 'Q111914931',
    'Q5092963', 'Q6789614', 'Q130611730', 'Q106689706', 'Q2339375', 'Q3184038', 'Q3553097', 'Q2925149',
    'Q3061795', 'Q3387785', 'Q12279211', 'Q1392479', 'Q12659878', 'Q110447530', 'Q125187794', 'Q28452957',
    'Q124222017', 'Q124221704', 'Q13135670', 'Q5167660', 'Q4734660', 'Q12301995', 'Q109042056', 'Q3487556',
    'Q65234851', 'Q137808644',
    # te algemeen, een variant van een kaas die er al staat, of te onzeker
    'Q21086869', 'Q4667307', 'Q84264477', 'Q10854293', 'Q19348479', 'Q3515867', 'Q3647449', 'Q55503457', 'Q93521114',
    'Q4251441', 'Q4251439', 'Q136842707', 'Q12040362', 'Q643697', 'Q142090039', 'Q3515577', 'Q3088301', 'Q16531604',
    'Q9065216', 'Q29956770', 'Q6094559',
}

# Land en streek waar Wikidata niets (bruikbaars) zegt.
LAND = {
    'Q25706007': ('Rusland', 'Adygea'), 'Q60852147': ('Rusland', 'Kabardië-Balkarië'), 'Q4375641': ('Rusland', None),
    'Q5714501': ('Libanon', None), 'Q6345284': ('Afghanistan', None), 'Q16623823': ('Kazachstan', None),
    'Q28495800': ('Marokko', None), 'Q141874486': ('Marokko', None), 'Q140285853': ('Algerije', None),
    'Q7705939': ('Tunesië', None), 'Q48999210': ('Syrië', None), 'Q118903983': ('Israël', None),
    'Q16968944': ('China', 'Tibet'), 'Q102119196': ('Ethiopië', None), 'Q55657702': ('Georgië', None),
    'Q2729808': ('Nederland', 'Zeeland'), 'Q28057184': ('België', None), 'Q2385063': ('België', 'Luik'),
    'Q141875786': ('België', 'Namen'), 'Q109019562': ('België', None), 'Q19952364': ('België', 'Waals-Brabant'),
    'Q125871252': ('België', 'Wallonië'), 'Q17636431': ('België', None), 'Q6094556': ('Argentinië', 'Chubut'),
    'Q138723230': ('Peru', 'Cajamarca'), 'Q9788727': ('Brazilië', None), 'Q106300633': ('Brazilië', None),
    'Q10370549': ('Brazilië', 'Minas Gerais'), 'Q10356078': ('Brazilië', None), 'Q65242480': ('Finland', None),
    'Q11998741': ('Denemarken', None), 'Q10638208': ('Denemarken', None), 'Q10648660': ('Noorwegen', None),
    'Q19381653': ('Noorwegen', None), 'Q19388968': ('Noorwegen', None), 'Q10435041': ('Zweden', None),
    'Q10682456': ('Zweden', None), 'Q11706433': ('Slowakije', None),
    'Q138543606': ('Tsjechië', None), 'Q2234158': ('Duitsland', None), 'Q2828784': ('Frankrijk', 'Bourgogne'), 'Q2863620': ('Frankrijk', None),
    'Q109017681': ('Frankrijk', 'Normandië'), 'Q141869624': ('Frankrijk', None), 'Q2940385': ('Frankrijk', 'Normandië'),
    'Q3373167': ('Frankrijk', 'Hauts-de-France'), 'Q17639154': ('Frankrijk', 'Auvergne'), 'Q2940396': ('Frankrijk', 'Poitou'), 'Q25395598': ('Frankrijk', None), 'Q117662902': ('Frankrijk', 'Savoie'),
    'Q92198680': ('Frankrijk', 'Savoie'), 'Q3531281': ('Frankrijk', 'Provence'), 'Q3531285': ('Frankrijk', 'Jura'),
    'Q3538049': ('Frankrijk', 'Normandië'), 'Q104758913': ('Frankrijk', 'Normandië'), 'Q2925189': ('Frankrijk', None), 'Q3555386': ('Frankrijk', 'Corsica'), 'Q2934036': ('Frankrijk', 'Corsica'),
    'Q2851769': ('Frankrijk', 'Provence'), 'Q19838149': ('Frankrijk', None), 'Q7370939': ('Frankrijk', None),
    'Q16673751': ('Frankrijk', None), 'Q3578798': ('Frankrijk', None), 'Q3317334': ('Frankrijk', 'Auvergne'),
    'Q19833850': ('Frankrijk', 'Tarn'), 'Q2079846': ('Frankrijk', 'Quercy'), 'Q808158': ('Frankrijk', 'Elzas'),
    'Q1551508': ('Frankrijk', 'Vogezen'), 'Q2934743': ('Frankrijk', 'Normandië'),
    'Q5028474': ('Spanje', 'Castilië-La Mancha'), 'Q9065213': ('Spanje', 'Asturië'),
    'Q20108763': ('Spanje', 'Catalonië'), 'Q899688': ('Zwitserland', 'Wallis'), 'Q1034893': ('Zwitserland', None),
    'Q122780697': ('Zwitserland', 'Graubünden'), 'Q126326705': ('Zwitserland', 'Bern'), 'Q112733211': ('Zwitserland', 'Schwyz'),
    'Q55503867': ('Zwitserland', 'Wallis'), 'Q24192245': ('Oostenrijk', 'Opper-Oostenrijk'), 'Q1499852': ('Oostenrijk', 'Karinthië'),
    'Q120446101': ('Italië', 'Abruzzen'), 'Q79087543': ('Italië', None), 'Q126372152': ('Italië', 'Piëmont'),
    'Q92183882': ('Italië', 'Sardinië'), 'Q10552364': ('Italië', 'Piëmont'), 'Q66363908': ('Italië', None),
    'Q3843559': ('Italië', 'Sicilië'), 'Q106597731': ('Italië', 'Basilicata'), 'Q3892901': ('Italië', 'Abruzzen'),
    'Q114212599': ('Italië', None), 'Q105512381': ('Italië', 'Piëmont'), 'Q25399729': ('Italië', 'Lombardije'),
    'Q136087957': ('Italië', 'Piëmont'), 'Q3647442': ('Italië', None), 'Q1086894': ('Italië', None),
    'Q84759802': ('Italië', 'Piëmont'), 'Q136814264': ('Italië', 'Sardinië'), 'Q2085762': ('Verenigde Staten', None), 'Q2309084': ('Verenigd Koninkrijk', 'Engeland'),
    'Q2569808': ('Verenigd Koninkrijk', 'Engeland'), 'Q120961735': ('Verenigd Koninkrijk', 'Engeland'),
    'Q80632571': ('Verenigd Koninkrijk', 'Wales'), 'Q80933664': ('Verenigd Koninkrijk', 'Engeland'),
    'Q124528358': ('Verenigde Staten', 'Minnesota'), 'Q124047868': ('Verenigde Staten', 'Minnesota'),
    'Q48780552': ('Canada', 'Québec'), 'Q135982854': ('Canada', 'Québec'), 'Q48748451': ('Canada', 'Québec'),
    'Q55600216': ('Canada', 'Québec'), 'Q6507021': ('Canada', 'Québec'), 'Q11570069': ('Japan', None),
    'Q85776492': ('Jemen', None), 'Q137719374': ('Albanië', None), 'Q2400579': ('Verenigd Koninkrijk', 'Wales'),
    'Q20061555': ('Portugal', 'Beira Baixa'), 'Q18470448': ('Portugal', 'Beira Baixa'), 'Q106689286': ('Turkije', None),
    'Q106617354': ('Turkije', None), 'Q6058154': ('Turkije', 'Izmir'), 'Q392118': ('Kroatië', None),
    'Q56257599': ('Griekenland', 'Chios'),
    'Q2122960': ('Spanje', 'Asturië'),
    'Q3099801': ('Frankrijk', 'Baskenland'), 'Q9065215': ('Spanje', 'Asturië'), 'Q9065218': ('Spanje', 'Asturië'), 'Q10980554': ('Spanje', 'Asturië'), 'Q11701578': ('Spanje', 'Asturië'),
    'Q11701592': ('Spanje', 'Asturië'), 'Q9065206': ('Spanje', 'Asturië'), 'Q5647339': ('Spanje', 'Asturië'),
    'Q9065225': ('Spanje', 'Asturië'), 'Q5493317': ('Spanje', 'Asturië'), 'Q3473732': ('Frankrijk', 'Corsica'),
    'Q61354754': ('Frankrijk', 'Corsica'), 'Q17623807': ('Frankrijk', 'Corsica'),
    'Q2998026': ('Frankrijk', 'Corsica'), 'Q3547589': ('Frankrijk', 'Corsica'), 'Q1192207': ('Frankrijk', 'Corsica'),
    'Q677647': ('Zwitserland', 'Fribourg'),
    'Q109729155': ('Denemarken', None), 'Q12901879': ('Frankrijk', 'Corsica'), 'Q7780958': ('Indonesië', 'Noord-Sumatra'),
}

# Namen: in Latijns schrift, of netter dan wat Wikidata als eerste geeft.
NAAM = {
    'Q25706007': 'Adygejski syr', 'Q60852147': 'Balkarski syr', 'Q4375641': 'Posjechonski syr', 
    'Q56257599': 'Mastelo Chiou', 'Q56257633': 'Armexia', 'Q139890123': 'Melichloro', 'Q136814264': 'Pecorino Brigante',
    'Q2936862': 'Cantonnier', 'Q2925622': 'Brique', 'Q109042056': "L'Estival", 'Q10684425': 'Svarta Sara',
    'Q12046987': 'Pribina', 'Q10638208': 'Potkæs', 'Q2400579': 'Teifi', 'Q2096655': 'Västerbottensost', 'Q572557': 'Stinking Bishop',
    'Q39047337': 'Berkswell', 'Q89889766': 'Džiugas', 'Q55657702': 'Guda', 'Q6094556': 'Chubut',
    'Q16840519': 'Golot', 'Q9065218': 'Queso de Oscos',
    'Q12536549': 'Byalo sirene', 'Q61497867': 'Dambalkhacho', 'Q138296509': 'Catupiry', 
    'Q140642229': 'Formaggio di Fossa di Sogliano',
}

# ---------------------------------------------------------------- automatische regels

GEEN_KAAS_P31 = {'dish', 'company', 'business', 'enterprise', 'hamlet', 'cooperative', 'agricultural cooperative',
                 'course', 'dessert', 'sauce', 'food additive', 'Wikimedia category', 'Balkan cuisine', 'process',
                 'organization', 'village', 'human settlement', 'monastery', 'recipe', 'snack'}
MERK_P31 = {'brand', 'trademark', 'food brand', 'trade name'}
GEEN_KAAS_BESCHRIJVING = re.compile(
    r'processed cheese|cheese sauce|snack|dairy brand|food additive|klooster|monast|instrument|hamlet|\bdish\b|'
    r'prato|contrefa|cheeses made in|cheeses from|classification|type of product|bedrijf|company|merkteken|'
    r'cheese spread|spread\b|sour cream|ancienne marque|war die Marke', re.I)
GEEN_KAAS_NAAM = re.compile(r'^(Category|Cookbook|Manufacture)\b|\bostar$|^Formaggi\b|^Продукты', re.I)

# "<volk> cheese" in soort of beschrijving -> land (en soms streek).
VOLK = [
    (r'asturian|asturiano|astúries|asturias', 'Spanje', 'Asturië'), (r'quebec|québécois|québec', 'Canada', 'Québec'),
    (r'\bcorse\b|corsica', 'Frankrijk', 'Corsica'), (r'sardinian|sardo|sardegna', 'Italië', 'Sardinië'),
    (r'sicilian|siciliano|siciliana', 'Italië', 'Sicilië'), (r'piemont', 'Italië', 'Piëmont'),
    (r'valtellina', 'Italië', 'Lombardije'), (r'savoie', 'Frankrijk', 'Savoie'), (r'tyrol', 'Oostenrijk', 'Tirol'),
    (r'french|français|francese|francés|französisch|fromage du loiret|charente', 'Frankrijk', None),
    (r'italian|italiano|italienisch|formaggio (italiano|tipico)', 'Italië', None),
    (r'spanish|español|spanisch|alacant|valencià|país vasco|león', 'Spanje', None),
    (r'swiss|suisse|svizzero|schweiz', 'Zwitserland', None), (r'austrian|austríaco|kärntner', 'Oostenrijk', None),
    (r'german|deutsch', 'Duitsland', None), (r'dutch', 'Nederland', None), (r'belgian|belge', 'België', None),
    (r'english|\bengland', 'Verenigd Koninkrijk', 'Engeland'), (r'scottish', 'Verenigd Koninkrijk', 'Schotland'),
    (r'welsh', 'Verenigd Koninkrijk', 'Wales'), (r'british|britannique', 'Verenigd Koninkrijk', None),
    (r'irish', 'Ierland', None), (r'norwegian', 'Noorwegen', None), (r'swedish|schwedisch|hushållsost', 'Zweden', None),
    (r'danish', 'Denemarken', None), (r'finnish', 'Finland', None), (r'portugu', 'Portugal', None),
    (r'greek', 'Griekenland', None), (r'turkish|türk', 'Turkije', None), (r'croatian|kroatien', 'Kroatië', None),
    (r'yemeni', 'Jemen', None), (r'peruvian', 'Peru', None), (r'brazil|brasileir|minas gerais', 'Brazilië', None),
    (r'canadian|canada', 'Canada', None), (r'czech', 'Tsjechië', None), (r'japanese', 'Japan', None),
    (r'egyptian', 'Egypte', None), (r'georgian', 'Georgië', None), (r'armenian', 'Armenië', None),
    (r'bulgarian', 'Bulgarije', None), (r'israeli', 'Israël', None), (r'russian|russe', 'Rusland', None),
    (r'polish', 'Polen', None), (r'lithuanian', 'Litouwen', None), (r'latvian', 'Letland', None),
    (r'albanian|albania', 'Albanië', None), (r'argentin', 'Argentinië', None), (r'mongol', 'Mongolië', None),
    (r'american|améric|united states|minnesota|wisconsin', 'Verenigde Staten', None), (r'mexican', 'Mexico', None),
]
ALGEMEEN_VOLK = re.compile(r'^(\w+) cheese$')  # "Serbian cheese": een verzameling, geen kaas

STIJL = [
    ('blauw', {'blue cheese'}),
    ('gewassen-korst', {'washed-rind cheese'}),
    ('witte-korst', {'white mold-rind cheese', 'bloomy-rind cheese', 'Camembert', 'brie'}),
    ('vers', {'fresh cheese', 'cream cheese', 'fromage frais', 'cottage cheese', 'requeijão', 'ricotta', 'quark'}),
    ('hard', {'pressed cooked cheese', 'Granular cheese', 'hard cheese', 'Bergkäse'}),
    ('halfhard', {'pressed uncooked cheese', 'semi-hard cheese', 'pressed half-cooked cheese'}),
]
MELK = {"cow's milk": 'koe', "cow's-milk cheese": 'koe', 'sheep milk': 'schaap', 'sheep milk cheese': 'schaap',
        'goat milk': 'geit', 'goat cheese': 'geit', 'water buffalo milk': 'buffel', 'buffalo milk': 'buffel',
        'mozzarella': None, 'mixed milk cheese': 'gemengd'}
OVERBODIG = re.compile(r'\s*\((cheese|kaas|fromage|formaggio|queso|queijo|Käse|ost|sýr|marque fromagère)\)$|'
                       r'\s+(cheese|PDO|DOP|AOP|AOC|PAT)$|^Category:', re.I)


def norm(s):
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


LOS = set('cheese cheeses kaas kase fromage formaggio queso queijo queixo formatge sir syr sajt ser peyniri ost juusto '
          'pdo dop aop aoc igp pgi bob bga pat de di del della dei du des la le les el il lo da do dos das d l the of'.split())


def kern(s):
    """Naam zonder 'kaas'-woorden en lidwoorden: 'Queso de La Peral' en 'La Peral' zijn dezelfde."""
    return ''.join(t for t in norm(s).split() if t not in LOS)


def latijn(s):
    return bool(s) and not re.search(r'[Ͱ-ϿЀ-ӿԱ-֏ა-ჿ぀-ヿ一-鿿가-힯؀-ۿ֐-׿]', s)


def lijst(v, k):
    return [x for x in (v.get(k) or '').split('|') if x]


def paren(v, k):
    return dict(x.split('=', 1) for x in lijst(v, k) if '=' in x)


# ---------------------------------------------------------------- ophalen

def vraag(query):
    url = SPARQL + '?' + urllib.parse.urlencode({'query': query})
    req = urllib.request.Request(url, headers={'Accept': 'application/sparql-results+json',
                                               'User-Agent': 'a-point-catalog/1.0'})
    for poging in range(4):
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.load(r)['results']['bindings']
        except Exception:
            if poging == 3:
                raise
            time.sleep(5 * (poging + 1))


def ophalen():
    """Alle kaas-items zonder onderklassen die nog niet via catalog-wikidata.json of de details in de catalogus staan."""
    q = lambda b, k: b.get(k, {}).get('value', '').rsplit('/', 1)[-1]
    items = {}
    for cls in ('{ ?item (wdt:P31|wdt:P279)/wdt:P279* wd:Q10943 }',
                '{ ?item wdt:P31 wd:Q3546121 } UNION { ?item wdt:P31 wd:Q27926484 }'):
        for b in vraag('SELECT ?item (SAMPLE(?sub) AS ?hasSub) WHERE { %s OPTIONAL { ?sub wdt:P279 ?item } } '
                       'GROUP BY ?item' % cls):
            items[q(b, 'item')] = items.get(q(b, 'item')) or bool(b.get('hasSub'))
    bekend = {e['id'][3:].upper() for e in json.load(open(f'{ROOT}/src/data/catalog-wikidata.json'))}
    bekend |= {d['q'] for d in json.load(open(f'{ROOT}/src/data/catalog-details.json')).values() if d.get('q')}
    kandidaten = sorted(k for k, sub in items.items() if not sub and k not in bekend and re.fullmatch(r'Q\d+', k))
    print(len(items), 'kaas-items,', len(kandidaten), 'nog niet in de catalogus')

    talen = ','.join(f'"{t}"' for t in TALEN)
    data = {}
    for i in range(0, len(kandidaten), 80):
        waarden = ' '.join('wd:' + k for k in kandidaten[i:i + 80])
        rows = vraag(f'''SELECT ?item (SAMPLE(?s) AS ?sl)
  (GROUP_CONCAT(DISTINCT ?p31l; separator="|") AS ?p31ls) (GROUP_CONCAT(DISTINCT ?p279l; separator="|") AS ?p279ls)
  (GROUP_CONCAT(DISTINCT CONCAT(LANG(?d), "=", ?d); separator="|") AS ?descs)
  (GROUP_CONCAT(DISTINCT ?regl; separator="|") AS ?regs) (GROUP_CONCAT(DISTINCT ?rc; separator="|") AS ?regCountries)
  (GROUP_CONCAT(DISTINCT ?matl; separator="|") AS ?mats) (GROUP_CONCAT(DISTINCT ?c; separator="|") AS ?countries)
  (GROUP_CONCAT(DISTINCT CONCAT(LANG(?lab), "=", ?lab); separator="|") AS ?labels) WHERE {{
  VALUES ?item {{ {waarden} }}
  OPTIONAL {{ ?item wikibase:sitelinks ?s }}
  OPTIONAL {{ ?item wdt:P31 ?p31 . ?p31 rdfs:label ?p31l FILTER(LANG(?p31l)="en") }}
  OPTIONAL {{ ?item wdt:P279 ?p279 . ?p279 rdfs:label ?p279l FILTER(LANG(?p279l)="en") }}
  OPTIONAL {{ ?item schema:description ?d FILTER(LANG(?d) IN ("nl","en","fr","de","it","es","pt","ca")) }}
  OPTIONAL {{ ?item wdt:P131 ?reg . OPTIONAL {{ ?reg rdfs:label ?regl FILTER(LANG(?regl)="nl") }}
             OPTIONAL {{ ?reg wdt:P17 ?rc }} }}
  OPTIONAL {{ ?item wdt:P186 ?mat . ?mat rdfs:label ?matl FILTER(LANG(?matl)="en") }}
  OPTIONAL {{ ?item wdt:P495 ?c }}
  OPTIONAL {{ ?item rdfs:label ?lab FILTER(LANG(?lab) IN ({talen})) }}
}} GROUP BY ?item''')
        for b in rows:
            v = {k: b[k]['value'] for k in b if k != 'item' and b[k]['value']}
            for k in ('regCountries', 'countries'):
                if k in v:
                    v[k] = '|'.join(x.rsplit('/', 1)[-1] for x in v[k].split('|'))
            data[q(b, 'item')] = v
        time.sleep(1)

    landen = sorted({c for v in data.values() for c in lijst(v, 'countries') + lijst(v, 'regCountries')})
    land = {}
    for b in vraag('SELECT ?c ?nl (GROUP_CONCAT(DISTINCT ?code; separator="|") AS ?codes) WHERE { VALUES ?c { %s } '
                   'OPTIONAL { ?c rdfs:label ?nl FILTER(LANG(?nl)="nl") } OPTIONAL { ?c wdt:P37 ?l . ?l wdt:P424 ?code } } '
                   'GROUP BY ?c ?nl' % ' '.join('wd:' + c for c in landen)):
        land[q(b, 'c')] = {'nl': b.get('nl', {}).get('value', ''), 'talen': b.get('codes', {}).get('value', '')}
    with open(RAW, 'w') as f:
        json.dump({'_bron': 'Wikidata (CC0), ' + time.strftime('%Y-%m-%d'), 'landen': land, 'kazen': data},
                  f, ensure_ascii=False, indent=0, sort_keys=True)
    print(len(data), 'kandidaten opgeslagen in', os.path.relpath(RAW, ROOT))


# ---------------------------------------------------------------- bouwen

# Landen die Wikidata als land geeft maar die in de catalogus een streek zijn.
STREEK_ALS_LAND = {'Québec': ('Canada', 'Québec'), 'Engeland': ('Verenigd Koninkrijk', 'Engeland'),
                   'Schotland': ('Verenigd Koninkrijk', 'Schotland'), 'Wales': ('Verenigd Koninkrijk', 'Wales')}


def bestaande_namen():
    """Alle namen waaronder een kaas al in de catalogus staat, ook beschermde namen en alternatieve namen."""
    namen = set()
    voeg = lambda n: n and (namen.add(norm(n)), namen.add('k:' + kern(n)))
    for f in ('catalog', 'catalog-makers', 'catalog-wikidata', 'catalog-lists'):
        for e in json.load(open(f'{ROOT}/src/data/{f}.json')):
            voeg(e['name'])
    gi = json.load(open(f'{ROOT}/src/data/catalog-gi.json'))
    for e in gi['nieuw']:
        voeg(e['name'])
    for u in gi['bijwerken'].values():
        voeg(u.get('name'))
    for k in json.load(open(f'{ROOT}/scripts/data/eambrosia-kazen.json'))['kazen']:
        for n in k['namen']:
            voeg(n)
    for d in json.load(open(f'{ROOT}/src/data/catalog-details.json')).values():
        for n in d.get('n', []):
            voeg(n)
    namen.discard('')
    namen.discard('k:')
    return namen


def bouwen():
    raw = json.load(open(RAW))
    land, kazen = raw['landen'], raw['kazen']
    gezien = bestaande_namen()
    uit, reden = [], Counter()

    # Bekendste eerst, zodat bij dubbelen het item met de meeste Wikipedia-artikelen blijft.
    for q, v in sorted(kazen.items(), key=lambda kv: (-int(kv[1].get('sl', 0)), int(kv[0][1:]))):
        labels, besch = paren(v, 'labels'), paren(v, 'descs')
        p31, p279 = set(lijst(v, 'p31ls')), set(lijst(v, 'p279ls'))
        tekst = ' | '.join([*p31, *p279, *besch.values()])
        if q in WEG:
            reden['handmatig weg'] += 1
            continue
        if p31 & GEEN_KAAS_P31 and q not in LAND:
            reden['gerecht/bedrijf/plaats'] += 1
            continue
        if GEEN_KAAS_BESCHRIJVING.search(' | '.join(besch.values())) or 'cheese spread' in p279:
            reden['geen kaas volgens beschrijving'] += 1
            continue
        if 'processed cheese' in p279 and p31 & MERK_P31:
            reden['smeltkaasmerk'] += 1
            continue

        # Land: handmatig, herkomst, streek, of afgeleid uit soort en beschrijving.
        landen = [land[c]['nl'] for c in lijst(v, 'countries') if land.get(c, {}).get('nl')]
        regio_landen = [land[c]['nl'] for c in lijst(v, 'regCountries') if land.get(c, {}).get('nl')]
        streek = None
        regios = lijst(v, 'regs')
        if len(regios) == 1:
            streek = regios[0]
        if q in LAND:
            naar_land, s = LAND[q]
            streek = s or streek
        elif len(landen) == 1 or (landen and len(set(landen)) == 1):
            naar_land = landen[0]
        elif landen and set(landen) & set(regio_landen):
            naar_land = sorted(set(landen) & set(regio_landen))[0]
        elif regio_landen and len(set(regio_landen)) == 1:
            naar_land = regio_landen[0]
        else:
            naar_land = None
            for patroon, l, s in VOLK:
                if re.search(patroon, tekst, re.I) and (not landen or l in landen):
                    naar_land, streek = l, streek or s
                    break
            if not naar_land and landen:
                naar_land = landen[0]
        if not naar_land:
            reden['geen land'] += 1
            continue
        if naar_land in STREEK_ALS_LAND:
            naar_land, s = STREEK_ALS_LAND[naar_land]
            streek = streek or s
        if not streek:  # "Asturian cheese" zegt ook iets over de streek
            streek = next((s for patroon, l, s in VOLK if s and l == naar_land and re.search(patroon, tekst, re.I)), None)

        # Naam: Nederlands, Engels, de taal van het land, of een andere naam in Latijns schrift.
        codes = [c for code in lijst(v, 'countries') + lijst(v, 'regCountries')
                 for c in land.get(code, {}).get('talen', '').split('|') if c]
        volgorde = ['nl', 'en', *codes, 'fr', 'it', 'es', 'de', 'pt', 'ca']
        naam = NAAM.get(q) or next((labels[t] for t in volgorde if latijn(labels.get(t))), None) or next(
            (n for n in labels.values() if latijn(n)), None)
        if not naam or re.fullmatch(r'Q\d+', naam):
            reden['geen naam in Latijns schrift'] += 1
            continue
        if q not in NAAM:
            naam = OVERBODIG.sub('', naam).strip()
        naam = naam[0].upper() + naam[1:]
        if GEEN_KAAS_NAAM.search(naam):
            reden['geen kaas volgens naam'] += 1
            continue
        m = ALGEMEEN_VOLK.match(labels.get('en', ''))
        if m and q not in NAAM and any(re.search(p, m.group(1), re.I) for p, _, _ in VOLK) and not lijst(v, 'regs'):
            reden['verzameling ("Italian cheese")'] += 1
            continue

        # Dubbel? Kijk naar alle namen van het item, niet alleen de gekozen naam.
        sleutels = {norm(naam), 'k:' + kern(naam)} | {norm(n) for n in labels.values() if latijn(n)} | {
            'k:' + kern(n) for n in labels.values() if latijn(n)}
        sleutels -= {'', 'k:'}
        if sleutels & gezien:
            reden['staat al in de catalogus'] += 1
            continue
        gezien |= {norm(naam), 'k:' + kern(naam)}

        e = {'id': 'wd-' + q.lower(), 'name': naam, 'country': naar_land}
        if streek and streek != naar_land:
            e['region'] = streek
        dieren = {MELK[x] for x in p31 | p279 | set(lijst(v, 'mats')) if MELK.get(x)}
        if 'gemengd' in dieren or len(dieren) > 1:
            e['milkAnimal'] = 'gemengd'
        elif len(dieren) == 1:
            e['milkAnimal'] = dieren.pop()
        stijlen = [s for s, keys in STIJL if (p31 | p279) & keys]
        if len(stijlen) == 1:
            e['style'] = stijlen[0]
        uit.append(e)

    uit.sort(key=lambda e: norm(e['name']))
    with open(OUT, 'w') as f:
        f.write('[\n' + ',\n'.join('  ' + json.dumps(e, ensure_ascii=False) for e in uit) + '\n]\n')
    print(len(uit), 'extra kazen uit Wikidata in', os.path.relpath(OUT, ROOT))
    for k, n in reden.most_common():
        print(f'  {n:4} {k}')
    print(Counter(e['country'] for e in uit).most_common(15))
    print(sum('style' in e for e in uit), 'met stijl;', sum('milkAnimal' in e for e in uit), 'met melkdier;',
          sum('region' in e for e in uit), 'met streek')


if __name__ == '__main__':
    if '--ophalen' in sys.argv:
        ophalen()
    bouwen()
