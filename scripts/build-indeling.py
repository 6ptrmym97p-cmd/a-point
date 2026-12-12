"""Per kaas: soort, korst, melkdier en rauwe melk, met de bron erbij. Schrijft src/data/catalog-indeling.json.

    python3 scripts/build-indeling.py --ophalen   # Wikidata opnieuw ophalen naar scripts/data/wikidata-indeling.json
    python3 scripts/build-indeling.py             # src/data/catalog-indeling.json opnieuw bouwen
    python3 scripts/build-indeling.py --rapport   # daarnaast per kaas de uitkomst en de bron, om na te lopen

Soort (één per kaas; een bijzondere soort gaat voor de stevigheid):
  smelt  Smeltkaas        wei      Weikaas (ricotta, brunost)      pekel  Pekelkaas (feta, halloumi)
  blauw  Blauwe kaas      pasta-filata  Pasta filata (mozzarella, provolone)
  vers   Vers             zacht    Zacht      halfhard  Halfhard    hard  Hard
Korst:
  witte-schimmel  Witte schimmelkorst (brie)     gewassen  Gewassen korst (munster, taleggio)
  natuurlijk      Natuurlijke korst (comté, crottin)   coating  Met coating of was (gouda, edam)   geen  Zonder korst
Melkdier: koe, geit, schaap, buffel, gemengd (meer dan één dier).

Bronnen, van sterk naar zwak:
  1. scripts/data/indeling-hand.json: met de hand nagelopen, gaat altijd voor.
  2. De met de hand ingevoerde catalogus (src/data/catalog.json, catalog-makers.json, nieuwe kazen uit eAmbrosia).
  3. Wikidata (CC0): klassen (P31/P279), materiaal (P186) en omschrijvingen in acht talen.
  4. De naam (Pecorino is schaap, Gorgonzola is blauw) en de Wikipedia-lijst waar de kaas uit komt.
Wat geen bron zegt, blijft leeg: liever geen soort dan een verkeerde.

Het resultaat bevat alleen kazen waar iets verandert ten opzichte van de bronbestanden; src/lib/catalogIndeling.ts zet dat
over de catalogus heen (na de eAmbrosia-laag, dus met de ids die overblijven).
"""
import json, os, re, sys, time, unicodedata, urllib.parse, urllib.request
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = f'{ROOT}/src/data'
WD = f'{ROOT}/scripts/data/wikidata-indeling.json'
HAND = f'{ROOT}/scripts/data/indeling-hand.json'

SOORTEN = ['smelt', 'wei', 'pekel', 'blauw', 'pasta-filata', 'vers', 'zacht', 'halfhard', 'hard']
BIJZONDER = ['smelt', 'wei', 'pekel', 'blauw', 'pasta-filata']
KORSTEN = ['witte-schimmel', 'gewassen', 'natuurlijk', 'coating', 'geen']
DIEREN = ['koe', 'geit', 'schaap', 'buffel']
# De oude soorten in de bronbestanden: twee daarvan waren eigenlijk een korst.
OUD = {'witte-korst': ('zacht', 'witte-schimmel'), 'gewassen-korst': ('zacht', 'gewassen')}


def norm(s):
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'\s+', ' ', re.sub(r"[^a-z0-9' -]+", ' ', s)).strip()


def rx(*words):
    return re.compile(r'(?<![a-z])(' + '|'.join(words) + r')(?![a-z])')


# ---------- Wikidata: klassen ----------
KLASSE_SOORT = {
    'processed cheese': 'smelt', 'cheese spread': 'smelt', 'smeltkaas': 'smelt',
    'whey cheese': 'wei', 'Ricotta': 'wei', 'Brunost': 'wei',
    'brined cheese': 'pekel', 'white cheese': 'pekel', 'Beyaz peynir': 'pekel', 'Telemea': 'pekel',
    'blue cheese': 'blauw',
    'pasta filata': 'pasta-filata', 'string cheese': 'pasta-filata', 'mozzarella': 'pasta-filata', 'Provolone': 'pasta-filata',
    'Caciocavallo': 'pasta-filata', 'provola': 'pasta-filata', 'Burrata': 'pasta-filata',
    'fresh cheese': 'vers', 'cream cheese': 'vers', 'curd cheese': 'vers', 'cottage cheese': 'vers', 'farmer cheese': 'vers',
    'fromage frais': 'vers', 'fromage blanc': 'vers', 'acid-set cheese': 'vers', 'quark': 'vers',
    'soft cheese': 'zacht', 'white mold-rind cheese': 'zacht', 'natural-rind soft cheese': 'zacht', 'very high-moisture cheese': 'zacht',
    'semi-hard cheese': 'halfhard', 'pressed uncooked cheese': 'halfhard', 'medium-moisture cheese': 'halfhard', 'high-moisture cheese': 'halfhard',
    'gouda': 'halfhard', 'schnittkäse': 'halfhard', 'toma cheese': 'halfhard',
    'hard cheese': 'hard', 'pressed cooked cheese': 'hard', 'Grana Cheese': 'hard', 'low-moisture cheese': 'hard', 'Bergkäse': 'hard',
    'Alpkäse': 'hard', 'Alpine cheese': 'hard', 'Emmental': 'hard', 'Cheddar cheese': 'hard', 'Graviera': 'hard',
}
KLASSE_KORST = {
    'white mold-rind cheese': 'witte-schimmel', 'washed-rind cheese': 'gewassen', 'natural-rind soft cheese': 'natuurlijk',
}
KLASSE_MELK = {
    "cow's-milk cheese": 'koe', 'goat cheese': 'geit', 'sheep milk cheese': 'schaap', "buffalo's milk-cheese": 'buffel',
    'mixed milk cheese': 'gemengd', 'Pecorino': 'schaap',
}
MATERIAAL_MELK = {
    "cow's milk": 'koe', 'cow': 'koe', "cow's-milk cheese": 'koe', 'goat milk': 'geit', 'goat cheese': 'geit', 'sheep milk': 'schaap',
    'sheep milk cheese': 'schaap', 'water buffalo milk': 'buffel', 'buffalo milk': 'buffel',
}

# ---------- Omschrijvingen (en, nl, fr, de, it, es, pt) ----------
OMSCHRIJVING_SOORT = [
    ('smelt', rx('processed cheese', 'cheese spread', 'smeltkaas', 'fromage fondu', 'schmelzkase', 'formaggio fuso', 'queso fundido')),
    ('wei', rx('whey cheese', 'from whey', 'made from whey', 'weikaas', 'van wei', 'fromage de lactoserum', 'de lactoserum', 'formaggio di siero',
               'da siero', 'molkenkase', 'requeson', 'ricotta')),
    ('pekel', rx('brined', 'in brine', 'white brined', 'brine cheese', 'pickled cheese', 'pekelkaas', 'in pekel', 'en saumure', 'in salamoia',
                 'en salmuera', 'salzlake', 'em salmoura')),
    ('blauw', rx('blue cheese', 'blue-veined', 'blue veined', 'blue mould', 'blue mold', 'blauwe kaas', 'blauwschimmel\\w*', 'blauwe schimmel',
                 'pate persillee', 'fromage bleu', 'erborinato', 'formaggio erborinato', 'blauschimmel\\w*', 'queso azul', 'queijo azul')),
    ('pasta-filata', rx('pasta filata', 'stretched curd', 'stretched-curd', 'stretch curd', 'plastic curd', 'string cheese', 'pate filee',
                        'a pasta filata', 'filamentkase', 'brühkäse', 'bruhkase', 'hilado')),
    ('vers', rx('fresh cheese', 'cream cheese', 'curd cheese', 'cottage cheese', 'farmer cheese', 'unripened', 'unaged', 'verse kaas', 'roomkaas',
                'kwark', 'fromage frais', 'formaggio fresco', 'frischkase', 'queso fresco', 'queijo fresco', 'quark')),
    ('zacht', rx('soft cheese', 'soft-ripened', 'soft ripened', 'soft, ', 'soft and', 'soft rind', 'zachte kaas', 'zachte', 'pate molle',
                 'fromage a pate molle', 'pasta molle', 'formaggio molle', 'weichkase', 'queso blando', 'queijo mole', 'queso de pasta blanda')),
    ('halfhard', rx('semi-hard', 'semi hard', 'semihard', 'semi-firm', 'semi firm', 'halfharde', 'halfhard', 'halfzachte', 'semi-soft', 'semi soft',
                    'pate pressee non cuite', 'pressed uncooked', 'uncooked pressed', 'pasta semidura', 'semiduro', 'semidura', 'semi-cotta',
                    'schnittkase', 'halbfester', 'semicurado', 'semi-curado', 'semi-duro')),
    ('hard', rx('hard cheese', 'extra-hard', 'extra hard', 'very hard', 'harde kaas', 'harde', 'pate pressee cuite', 'pressed cooked',
                'cooked pressed', 'pasta dura', 'formaggio duro', 'hartkase', 'queso duro', 'queijo duro', 'grana', 'hard, ', 'hard and', 'firm cheese')),
]
OMSCHRIJVING_KORST = [
    ('witte-schimmel', rx('bloomy', 'bloomy-rind', 'bloomy rind', 'white mould', 'white mold', 'white rind', 'white-rind', 'witte korst', 'witte schimmel',
                          'croute fleurie', 'crosta fiorita', 'weissschimmel\\w*', 'weisschimmel\\w*', 'camembert-type', 'brie-type')),
    ('gewassen', rx('washed rind', 'washed-rind', 'smear-ripened', 'smear ripened', 'smear', 'gewassen korst', 'croute lavee', 'a croute lavee',
                    'crosta lavata', 'rotschmiere', 'rotschimmel\\w*', 'corteza lavada', 'stinky')),
    ('natuurlijk', rx('natural rind', 'natural-rind', 'natuurlijke korst', 'croute naturelle', 'crosta naturale', 'clothbound', 'cloth-bound',
                      'cloth bound', 'naturrinde')),
    ('coating', rx('wax', 'waxed', 'paraffin', 'paraffine', 'coated', 'coating', 'cire', 'cera', 'wachs')),
]
OMSCHRIJVING_MELK = [
    ('koe', rx("cow's", "cows'", 'cow', 'cows', 'cow milk', 'koemelk', 'koeienmelk', 'de vache', 'vache', 'vaccino', 'di vacca', 'vaccina', 'kuhmilch',
              'de vaca', 'vaca', 'bovino')),
    ('geit', rx('goat', "goat's", 'goats', 'geit', 'geitenmelk', 'geitenkaas', 'chevre', 'de chevre', 'capra', 'di capra', 'caprino', 'ziegenmilch',
               'ziegenkase', 'ziege', 'de cabra', 'cabra', 'caprina')),
    ('schaap', rx('sheep', "sheep's", 'ewe', "ewe's", 'ewes', 'schapenmelk', 'schapenkaas', 'schaap', 'de brebis', 'brebis', 'pecora', 'di pecora',
                 'ovino', 'pecorino', 'schafmilch', 'schafskase', 'de oveja', 'oveja', 'ovelha')),
    ('buffel', rx('buffalo', "buffalo's", 'buffel', 'buffelmelk', 'bufflonne', 'bufala', 'di bufala', 'buffelmilch', 'bufala', 'bufalina', 'bufalo')),
]
RAUW = rx('raw milk', 'raw-milk', 'unpasteurized', 'unpasteurised', 'rauwe melk', 'rauwmelks\\w*', 'lait cru', 'au lait cru', 'latte crudo',
          'rohmilch\\w*', 'leche cruda', 'leite cru')
GEPAST = rx('pasteurized', 'pasteurised', 'gepasteuriseerd\\w*', 'pasteurise', 'pastorizzato', 'pasteurisiert\\w*', 'pasteurizada')

# ---------- Namen ----------
NAAM_SOORT = [
    ('smelt', rx('vache qui rit', 'laughing cow', 'velveeta', 'kraft singles', 'cancoillotte', 'smeltkaas', 'schmelzkase')),
    ('wei', rx('ricotta', 'ricotte', 'brunost', 'mysost', 'gjetost', 'geitost', 'prim', 'myzithra', 'mizithra', 'xynomyzithra', 'manouri', 'anthotyros',
               'anthotyro', 'urda', 'requeson', 'ziger', 'zieger', 'serac', 'brocciu', 'mesost', 'skuta', 'lor', 'ricottina', 'ricotta forte', 'scotta')),
    ('pekel', rx('feta', 'halloumi', 'hellim', 'telemea', 'sirene', 'beyaz peynir', 'domiati', 'akkawi', 'nabulsi', 'teleme', 'bijeli sir', 'bili sir',
                 'jibneh', 'gibna', 'travnicki', 'sjenicki', 'lighvan', 'tzfatit')),
    ('blauw', rx('bleu', 'blue', 'blu', 'blauw', 'azul', 'gorgonzola', 'roquefort', 'stilton', 'cabrales', 'danablu', 'cambozola', 'valdeon', 'gamonedo',
                 'picon', 'shropshire', 'rokpol', 'gorgonzola', 'castelmagno erborinato', 'bleu des causses', 'blauschimmel', 'stichelton')),
    ('pasta-filata', rx('mozzarella', 'provola', 'provolone', 'scamorza', 'caciocavallo', 'burrata', 'stracciatella', 'bocconcini', 'treccia',
                        'fior di latte', 'oaxaca', 'kashkaval', 'kaskaval', 'kasseri', 'kasar', 'suluguni', 'chechil', 'string cheese', 'quesillo',
                        'vastedda', 'ragusano', 'pallone di gravina', 'manteca', 'provoleta', 'trecce', 'nodini', 'cacio a cavallo', 'parenica',
                        'korbacik', 'korbaciky', 'oscypek', 'oszczypek', 'golka', 'redykolka')),
    ('zacht', rx('robiola', 'brie', 'camembert', 'coulommiers', 'chaource', 'epoisses', 'munster', 'maroilles', 'livarot', 'langres', 'crottin',
                 'vacherin', 'reblochon', 'taleggio', 'torta del casar', 'brillat')),
    ('halfhard', rx('gouda', 'edam', 'edammer', 'leerdammer', 'maasdammer', 'havarti', 'tilsiter', 'tilsit', 'fontina', 'raclette', 'morbier',
                    'port-salut', 'port salut', 'saint-paulin', 'tomme de', 'butterkase', 'esrom', 'danbo', 'samso', 'jarlsberg', 'tete de moine')),
    ('hard', rx('cheddar', 'emmental', 'emmentaler', 'gruyere', 'parmigiano', 'parmesan', 'grana', 'sbrinz', 'bergkase', 'alpkase', 'manchego')),
    ('vers', rx('quark', 'kwark', 'cottage', 'paneer', 'labneh', 'labne', 'fromage blanc', 'fromage frais', 'mascarpone', 'petit suisse', 'queso fresco',
                'queso blanco', 'tvorog', 'twarog', 'tvaroh', 'turo', 'cuajada', 'cream cheese', 'frischkase', 'huttenkase', 'quesito', 'requesón',
                'brousse', 'faisselle', 'caillebotte', 'jonchee', 'chenna', 'chhena', 'skyr', 'ayib', 'cuartirolo', 'crescenza', 'stracchino',
                'squacquerone', 'primo sale', 'giuncata', 'quark')),
]
NAAM_KORST = [
    ('witte-schimmel', rx('brie', 'camembert', 'coulommiers', 'chaource', 'brillat', 'neufchatel', 'explorateur', 'delice de bourgogne', 'carre de l\'est',
                          'baron bigod', 'tunworth', 'cambozola', 'saint-angel', 'pierre-robert', 'gratte-paille', 'boursault')),
    ('gewassen', rx('munster', 'maroilles', 'livarot', 'epoisses', 'langres', 'taleggio', 'limburger', 'herve', 'romadur', 'stinking bishop',
                    'vacherin', 'reblochon', 'mont d\'or', 'pont-l\'eveque', 'pont l\'eveque', 'soumaintrain', 'ami du chambertin', 'trappiste',
                    'abbaye', 'remoudou', 'rollot', 'tilsiter', 'tilsit', 'appenzeller', 'raclette', 'saint-paulin', 'port-salut', 'port salut')),
    ('coating', rx('gouda', 'edam', 'edammer', 'leerdammer', 'maasdam', 'maasdammer', 'leidse', 'leyden', 'beemster', 'old amsterdam', 'kanterkaas',
                   'frico', 'goudse', 'boerenkaas', 'boerenedammer', 'babybel', 'mimolette')),
]
NAAM_MELK = [
    ('schaap', rx('pecorino', 'pecorini', 'brebis', 'oveja', 'ovelha', 'schaf', 'sheep', 'ewe', 'schapen', 'schapenkaas', 'ovino', 'manchego', 'roquefort',
                 'feta', 'idiazabal', 'zamorano', 'roncal', 'ossau', 'canestrato pugliese', 'fiore sardo', 'kefalotyri', 'graviera kritis', 'oscypek',
                 'bryndza', 'lanark')),
    ('geit', rx('caprino', 'caprini', 'chevre', 'chevrotin', 'chabichou', 'crottin', 'cabra', 'cabrito', 'geit', 'geiten', 'geitenkaas', 'goat',
               'ziegen', 'ziege', 'kozi', 'kozji', 'valencay', 'pelardon', 'picodon', 'pouligny', 'selles-sur-cher', 'sainte-maure', 'rocamadour',
               'cabecou', 'banon', 'majorero', 'garrotxa', 'geitost')),
    ('buffel', rx('bufala', 'buffalo', 'bufalo', 'bufalina', 'buffel', 'bufflonne')),
]


def ophalen():
    """De Wikidata-gegevens van alle kazen met een Q-nummer, compact bewaard in scripts/data."""
    qs = sorted({q for q in qids().values()})
    ua = 'a-point-cheese-catalog/1.0 (catalog maintenance script)'
    queries = {
        'anc': 'SELECT ?item ?ancLabel WHERE { VALUES ?item { %s } ?item (wdt:P31|wdt:P279)/wdt:P279* ?anc . '
               'SERVICE wikibase:label { bd:serviceParam wikibase:language "en,nl,fr,de,it,es". } }',
        'mat': 'SELECT ?item ?matLabel WHERE { VALUES ?item { %s } ?item wdt:P186 ?mat . '
               'SERVICE wikibase:label { bd:serviceParam wikibase:language "en,nl,fr,de,it,es". } }',
        'desc': 'SELECT ?item ?d WHERE { VALUES ?item { %s } ?item schema:description ?d . '
                'FILTER(LANG(?d) IN ("en","nl","fr","de","it","es","pt","pl","cs","sv","el","tr")) }',
    }
    rows = {}
    for name, q in queries.items():
        rows[name] = []
        for i in range(0, len(qs), 150):
            body = urllib.parse.urlencode({'query': q % ' '.join('wd:' + x for x in qs[i:i + 150]), 'format': 'json'}).encode()
            for poging in range(5):
                try:
                    req = urllib.request.Request('https://query.wikidata.org/sparql', data=body, headers={'User-Agent': ua})
                    rows[name] += json.load(urllib.request.urlopen(req, timeout=120))['results']['bindings']
                    break
                except Exception as ex:  # noqa: BLE001
                    print(name, i, ex, file=sys.stderr)
                    time.sleep(5 * (poging + 1))
            time.sleep(1)
    klassen = set(KLASSE_SOORT) | set(KLASSE_KORST) | set(KLASSE_MELK) | {'raw-milk cheese', 'pasteurized milk cheese', 'smoked cheese'}
    out = defaultdict(dict)
    q_of = lambda r: r['item']['value'].rsplit('/', 1)[1]  # noqa: E731
    for r in rows['anc']:
        lbl = r['ancLabel']['value']
        if lbl in klassen:
            out[q_of(r)].setdefault('c', set()).add(lbl)
    for r in rows['mat']:
        out[q_of(r)].setdefault('m', set()).add(r['matLabel']['value'])
    for r in rows['desc']:
        out[q_of(r)].setdefault('d', {})[r['d']['xml:lang']] = r['d']['value']
    kazen = {q: {k: (sorted(v) if isinstance(v, set) else dict(sorted(v.items()))) for k, v in sorted(o.items())} for q, o in sorted(out.items())}
    json.dump({'_bron': f'Wikidata (CC0), {time.strftime("%Y-%m-%d")}: klassen (P31/P279), materiaal (P186) en omschrijvingen', 'kazen': kazen},
              open(WD, 'w'), ensure_ascii=False, indent=0)


def catalogus():
    """De catalogus zoals de app hem opbouwt (zie src/lib/catalog.ts), met de eAmbrosia-laag: dubbele samen, niet-kazen weg."""
    hand_ids = set()
    bron = []
    for f in ['catalog', 'catalog-makers', 'catalog-wikidata', 'catalog-wikidata-meer', 'catalog-lists']:
        for e in json.load(open(f'{DATA}/{f}.json')):
            bron.append(e)
            if f in ('catalog', 'catalog-makers'):
                hand_ids.add(e['id'])
    gi = json.load(open(f'{DATA}/catalog-gi.json'))
    weg, samen = set(gi['weg']), gi['samen']
    kazen = {}
    for e in bron:
        if e['id'] in weg or e['id'] in samen:
            continue
        kazen[e['id']] = {**e, **{k: v for k, v in gi['bijwerken'].get(e['id'], {}).items() if k not in ('bob', 'bga', 'nr')}}
    for e in gi['nieuw']:
        kazen[e['id']] = {k: v for k, v in e.items() if k not in ('bob', 'bga', 'nr')}
        if e.get('style') or e.get('milkAnimal'):
            hand_ids.add(e['id'])
    # Ook de nieuwe kazen uit de eAmbrosia-tabel met de hand: hun soort en melk zijn ingevuld uit het register.
    for i, u in gi['bijwerken'].items():
        if i in kazen and (u.get('style') or u.get('milkAnimal')):
            hand_ids.add(i)
    return kazen, hand_ids, samen


def qids():
    kazen, _, samen = catalogus()
    details = json.load(open(f'{DATA}/catalog-details.json'))
    extra = json.load(open(f'{ROOT}/scripts/data/catalog-lists-extra.json'))
    uit = {}
    for i in kazen:
        m = re.match(r'wd-(q\d+)$', i)
        q = m.group(1).upper() if m else (details.get(i, {}).get('q') or extra.get(i, {}).get('q'))
        if q:
            uit[i] = q
    # Wat een samengevoegd item wist, telt mee voor het item dat bleef.
    for oud, blijft in samen.items():
        m = re.match(r'wd-(q\d+)$', oud)
        if m and blijft not in uit:
            uit[blijft] = m.group(1).upper()
    return uit


def stem(bewijs, veld, waarde, bron, gewicht):
    bewijs[veld].append((waarde, bron, gewicht))


def zoek(regels, tekst):
    return [w for w, r in regels if r.search(tekst)]


def melk_uit(dieren):
    dieren = {d for d in dieren if d in DIEREN or d == 'gemengd'}
    if not dieren:
        return None
    if 'gemengd' in dieren or len(dieren) > 1:
        return 'gemengd'
    return next(iter(dieren))


def main():
    if '--ophalen' in sys.argv:
        ophalen()
    kazen, hand_ids, samen = catalogus()
    details = json.load(open(f'{DATA}/catalog-details.json'))
    details_en = json.load(open(f'{DATA}/catalog-details-en.json'))
    wd = json.load(open(WD))['kazen']
    hand = {k: v for k, v in json.load(open(HAND)).items() if not k.startswith('_')}
    q_van = qids()
    for i in hand:
        assert i in kazen, f'{i} uit indeling-hand.json staat niet (meer) in de catalogus'
    lijst_bron = json.load(open(f'{ROOT}/scripts/data/catalog-lists-extra.json'))

    uit, rapport = {}, []
    tel = Counter()
    for i, e in sorted(kazen.items()):
        bewijs = defaultdict(list)
        w = wd.get(q_van.get(i, ''), {})
        d = details.get(i, {})
        # 2. Met de hand ingevoerd.
        if i in hand_ids:
            s = e.get('style')
            if s in OUD:
                stem(bewijs, 'soort', OUD[s][0], 'hand', 5)
                stem(bewijs, 'korst', OUD[s][1], 'hand', 5)
            elif s:
                stem(bewijs, 'soort', s, 'hand', 5)
            if e.get('milkAnimal'):
                stem(bewijs, 'melk', e['milkAnimal'], 'hand', 5)
            if e.get('raw'):
                stem(bewijs, 'rauw', True, 'hand', 5)
        else:
            # 4. Uit een Wikipedia-lijst (List of blue cheeses, List of goat cheeses...) of een eerdere Wikidata-ronde.
            s = e.get('style')
            if s:
                stem(bewijs, 'soort', OUD.get(s, (s,))[0], 'bron', 1)
                if s in OUD:
                    stem(bewijs, 'korst', OUD[s][1], 'bron', 1)
            if e.get('milkAnimal'):
                stem(bewijs, 'melk', e['milkAnimal'], 'bron', 1)
            if e.get('raw'):
                stem(bewijs, 'rauw', True, 'bron', 1)
        # 3. Wikidata: klassen en materiaal (ook de Nederlandse labels in catalog-details.json).
        for c in w.get('c', []):
            if c in KLASSE_SOORT:
                stem(bewijs, 'soort', KLASSE_SOORT[c], f'klasse:{c}', 3)
            if c in KLASSE_KORST:
                stem(bewijs, 'korst', KLASSE_KORST[c], f'klasse:{c}', 3)
            if c in KLASSE_MELK:
                stem(bewijs, 'melk', KLASSE_MELK[c], f'klasse:{c}', 3)
            if c == 'raw-milk cheese':
                stem(bewijs, 'rauw', True, 'klasse', 3)
            if c == 'pasteurized milk cheese':
                stem(bewijs, 'rauw', False, 'klasse', 3)
        dieren = {MATERIAAL_MELK[m] for m in w.get('m', []) if m in MATERIAAL_MELK}
        if dieren:
            stem(bewijs, 'melk', melk_uit(dieren), 'materiaal', 4)
        if 'raw milk' in w.get('m', []):
            stem(bewijs, 'rauw', True, 'materiaal', 4)
        # Omschrijvingen: Wikidata in acht talen en de Nederlandse/Engelse in de app.
        teksten = list(w.get('d', {}).values()) + [d.get('d', ''), details_en.get(i, {}).get('d', '')]
        teksten += d.get('t', []) + details_en.get(i, {}).get('t', [])
        tekst = ' | '.join(norm(t) for t in teksten if t)
        for s in dict.fromkeys(zoek(OMSCHRIJVING_SOORT, tekst)):
            stem(bewijs, 'soort', s, 'omschrijving', 2)
        for k in dict.fromkeys(zoek(OMSCHRIJVING_KORST, tekst)):
            stem(bewijs, 'korst', k, 'omschrijving', 2)
        dieren = set(zoek(OMSCHRIJVING_MELK, tekst)) | {MATERIAAL_MELK.get(m) for m in d.get('m', []) + details_en.get(i, {}).get('m', [])}
        dieren.discard(None)
        if dieren:
            stem(bewijs, 'melk', melk_uit(dieren), 'omschrijving', 2)
        if RAUW.search(tekst) or any('rauwe melk' in m or 'raw milk' in m for m in d.get('m', [])):
            stem(bewijs, 'rauw', True, 'omschrijving', 2)
        elif GEPAST.search(tekst):
            stem(bewijs, 'rauw', False, 'omschrijving', 2)
        # 4. De naam.
        naam = norm(e['name'])
        for s in dict.fromkeys(zoek(NAAM_SOORT, naam)):
            stem(bewijs, 'soort', s, 'naam', 1.5)
        for k in dict.fromkeys(zoek(NAAM_KORST, naam)):
            stem(bewijs, 'korst', k, 'naam', 1.5)
        dieren = set(zoek(NAAM_MELK, naam))
        if dieren:
            stem(bewijs, 'melk', melk_uit(dieren), 'naam', 1.5)

        soort, korst, melk, rauw = kies(bewijs)
        # 1. Met de hand nagelopen gaat altijd voor.
        h = hand.get(i, {})
        if 's' in h:
            soort = h['s']
        if 'k' in h:
            korst = h['k']
        if 'm' in h:
            melk = h['m']
        if 'r' in h:
            rauw = h['r']
        # Verse kaas, pekelkaas, weikaas en smeltkaas hebben geen korst (tenzij de hand anders zegt).
        if soort in ('vers', 'pekel', 'wei', 'smelt') and 'k' not in h:
            korst = 'geen'
        assert soort in SOORTEN + [None], (i, soort)
        assert korst in KORSTEN + [None], (i, korst)
        assert melk in DIEREN + ['gemengd', None], (i, melk)

        tel['soort' if soort else 'geen soort'] += 1
        tel['korst' if korst else 'geen korst'] += 1
        tel['melk' if melk else 'geen melk'] += 1
        tel['rauw'] += bool(rauw)
        oud = (e.get('style'), e.get('milkAnimal'), bool(e.get('raw')))
        nieuw = (soort, melk, bool(rauw))
        if nieuw != oud or korst:
            uit[i] = {k: v for k, v in (('s', soort), ('k', korst), ('m', melk), ('r', 1 if rauw else None)) if v}
            if not uit[i]:
                uit[i] = {}
        rapport.append({'id': i, 'naam': e['name'], 'land': e.get('country'), 'soort': soort, 'korst': korst, 'melk': melk, 'rauw': rauw,
                        'oud': oud, 'hand': bool(h), 'bewijs': {k: v for k, v in bewijs.items()}, 'q': q_van.get(i),
                        'lijst': lijst_bron.get(i, {}).get('src')})

    json.dump({'_bron': 'scripts/build-indeling.py: soort, korst, melkdier en rauwe melk per kaas (Wikidata CC0, omschrijvingen, naam, met de hand nagelopen)',
               'kazen': dict(sorted(uit.items()))}, open(f'{DATA}/catalog-indeling.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    if '--rapport' in sys.argv:
        json.dump(rapport, open(sys.argv[sys.argv.index('--rapport') + 1], 'w'), ensure_ascii=False)
    n = len(kazen)
    print(f'{n} kazen: soort {tel["soort"]}, korst {tel["korst"]}, melkdier {tel["melk"]}, rauwe melk {tel["rauw"]}; '
          f'{len(uit)} anders dan de bronbestanden, {len(hand)} met de hand nagelopen')


def kies(bewijs):
    """Per veld de waarde met het meeste gewicht; een bijzondere soort (blauw, pasta filata...) gaat voor de stevigheid."""
    def beste(veld, kandidaten=None):
        score = Counter()
        for waarde, _, gewicht in bewijs.get(veld, []):
            if kandidaten is None or waarde in kandidaten:
                score[waarde] += gewicht
        if not score:
            return None, 0
        (w1, s1), *rest = score.most_common()
        # Twijfel tussen twee waarden met evenveel gewicht: liever niets.
        if rest and rest[0][1] == s1:
            return None, s1
        return w1, s1

    bijzonder, sb = beste('soort', BIJZONDER)
    stevig, ss = beste('soort', ['vers', 'zacht', 'halfhard', 'hard'])
    # Met de hand ingevoerd (gewicht 5) wint altijd; een bijzondere soort heeft genoeg aan een klasse of omschrijving (2+).
    hand_soort = next((w for w, b, _ in bewijs.get('soort', []) if b == 'hand'), None)
    # De handmatige catalogus kende alleen stevigheid en blauw: een bijzondere soort (pasta filata, wei...) gaat daar voor.
    if hand_soort and not (hand_soort in ('vers', 'zacht', 'halfhard', 'hard') and bijzonder and sb >= 1.5):
        soort = hand_soort
    elif bijzonder and sb >= 1.5:
        soort = bijzonder
    else:
        soort = stevig
    korst, _ = beste('korst')
    melk, _ = beste('melk')
    hand_melk = next((w for w, b, _ in bewijs.get('melk', []) if b == 'hand'), None)
    if hand_melk:
        melk = hand_melk
    r = [(w, g) for w, _, g in bewijs.get('rauw', [])]
    rauw = None
    if r:
        ja, nee = sum(g for w, g in r if w), sum(g for w, g in r if not w)
        rauw = True if ja > nee else (False if nee > ja else None)
    # Blauwe kaas: korst alleen als een bron die noemt; een korst die niet past bij de soort vervalt.
    if soort in ('vers', 'pekel', 'wei', 'smelt') and korst not in (None, 'geen'):
        korst = None
    return soort, korst, melk, rauw


if __name__ == '__main__':
    main()
