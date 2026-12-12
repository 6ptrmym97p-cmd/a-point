"""Extra kenmerken per kaas uit Wikidata (CC0): soort, melk, herkomst, keurmerk, vorm, links en Wikipedia-artikel.

Gebruik:
  python3 scripts/build-catalog-details.py <base.json> <values.json>
met de uitkomst van scripts/wikidata-details-base.rq en scripts/wikidata-details-values.rq.
Schrijft src/data/catalog-details.json: { catalogId: { q, d, wp, t, m, o, c, n, s, k, mk, y, ta, ea, inao, w } }, in het Nederlands,
en src/data/catalog-details-en.json met de Engelse teksten (d, wp, t, m, o, n, s, k, x) waar die anders zijn; de app laadt dat
tweede bestand alleen als hij in het Engels staat.

Omschrijvingen: de Nederlandse uit Wikidata, anders de Engelse vertaald met scripts/data/omschrijvingen-nl.json. Een omschrijving
die alleen het land noemt ("Franse kaas", "Italian cheese") laten we weg: het land staat er al. Staat een nieuwe Engelse
omschrijving nog niet in de vertaallijst, dan meldt het script dat; vul de lijst aan ("" = weglaten).

Wikidata-kazen koppelen we via hun Q-nummer. Handmatige kazen alleen als naam én land overeenkomen
en de naam niet bij meerdere Wikidata-items hoort; liever niets dan iets verkeerds.
"""
import json, re, sys, unicodedata
from collections import defaultdict

base_rows = json.load(open(sys.argv[1]))['results']['bindings']
value_rows = json.load(open(sys.argv[2]))['results']['bindings']
curated = json.load(open('src/data/catalog.json'))
# Ook de extra Wikidata-kazen (scripts/build-wikidata-meer.py): die koppelen we net zo via hun Q-nummer.
wikidata = json.load(open('src/data/catalog-wikidata.json')) + json.load(open('src/data/catalog-wikidata-meer.json'))


def norm(s):
    s = unicodedata.normalize('NFD', s or '')
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = re.sub(r'\s*\((cheese|kaas|fromage|formaggio|queso)\)$', '', s.lower())
    s = re.sub(r'\s+(cheese|pdo|dop|aop|aoc|pat)$', '', s)
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def qid(b):
    return b['item']['value'].rsplit('/', 1)[1]


def clean(v):
    return '' if re.fullmatch(r'Q\d+', v or '') else (v or '')


# Kenmerken waar Wikidata alleen een Engelse naam heeft: de Nederlandse.
VALUE_NL = {'pasteurized milk': 'gepasteuriseerde melk', 'soft cow dairy product': 'zacht zuivelproduct van koemelk',
            'triple cream': 'driedubbelroom', 'frustum': 'afgeknotte kegel', 'Lyon region': 'streek rond Lyon',
            'Maroilles Abbey': 'abdij van Maroilles', 'Jarlsberg Manor': 'landgoed Jarlsberg', 'forest of Bébour': 'woud van Bébour',
            'Tremola Valley': 'Val Tremola', 'cord': 'koord', 'Municipality of Nueva Helvecia': 'Nueva Helvecia'}


def labels(b):
    """(Nederlands, Engels) van een kenmerk; ontbreekt er een, dan de andere taal."""
    nl, en = clean(b.get('vnl', {}).get('value')), clean(b.get('ven', {}).get('value'))
    return (nl or VALUE_NL.get(en, en)), (en or nl)


GENERIC_NL = re.compile(r"(een )?(soort |type )?([\w-]+(se|sche) )?(traditionele )?kaas(soort)?( ?soort)?|(soort |type )[\w-]+(se|sche) kaas", re.I)
COUNTRIES_EN = r"(Italy|Turkey|Venezuela|Costa Rica|France|Slovenia|Spain|Switzerland|Argentina|DR Congo|Greece|Yemen|England)"
GENERIC_EN = re.compile(r"(an? )?(type of |kind of |variety of )?(traditional )?([A-Z]\w+ )?(traditional )?(type of )?cheese( variety)?|"
                        rf"(type of |variety of )?cheese (from|of|made in|produced in) {COUNTRIES_EN}|(type of )?cheese|[\w ]*\b(trademark|brand)", re.I)
DESC_NL = json.load(open('scripts/data/omschrijvingen-nl.json'))
# Nederlandse omschrijvingen zonder Engelse; de rest is algemeen en valt weg.
DESC_EN = {'schapenkaas': "sheep's milk cheese", 'Nederlands kaasmerk': 'Dutch cheese brand'}
missing = set()
unknown = set()  # per kaas opnieuw gevuld
missing_q = {}


def descriptions(nl, en):
    """(Nederlands, Engels) of None, zonder omschrijvingen die alleen 'kaas uit <land>' zeggen."""
    # Een verkeerd gekoppeld Wikidata-item (doorverwijspagina, lijst) zegt niets over de kaas.
    nl = '' if re.match(r'wikimedia', nl or '', re.I) else nl
    en = '' if re.match(r'wikimedia', en or '', re.I) else en
    if en in DESC_NL and not DESC_NL[en]:
        en = ''
    elif en and GENERIC_EN.fullmatch(en) and en not in DESC_NL:
        en = ''
    if nl and GENERIC_NL.fullmatch(nl):
        nl = ''
    if not nl and en:
        if en in DESC_NL:
            nl = DESC_NL[en]
        else:
            missing.add(en)
            unknown.add(en)
    if nl and not en:
        en = DESC_EN.get(nl, '')
    return nl or None, en or None


# Te algemene "soorten" zeggen niets over déze kaas.
GENERIC = {'kaas', 'cheese', 'kaassoort', 'type of cheese', 'voedsel', 'food', 'zuivelproduct', 'dairy product',
           'zuivel', 'dairy', 'product', 'merk', 'brand', 'handelsmerk', 'trademark'}

# Soorten die alleen land of melkdier herhalen (staat al elders) of niets toevoegen.
REPEATS = re.compile(r'(\w+(se|sche) kaas|\w*melkkaas|schapenkaas|geitenkaas|buffelkaas|industriele kaas|industrial cheese|\w+ cheese from \w+)$')
# Engelse labels waar Wikidata nog geen Nederlandse naam heeft.
NL = {'raw-milk cheese': 'rauwmelkse kaas', 'artisan cheese': 'ambachtelijke kaas', 'farmhouse cheese': 'boerenkaas',
      'pasta filata cheese': 'pasta filata', 'pressed cheese': 'geperste kaas', 'soft cheese': 'zachte kaas',
      'smoked cheese': 'gerookte kaas', 'whey cheese': 'wei-kaas', 'brined cheese': 'pekelkaas',
      'washed-rind cheese': 'gewassen korstkaas', 'bloomy-rind cheese': 'witschimmelkaas', 'blue cheese': 'blauwschimmelkaas',
      'alpine cheese': 'alpenkaas'}
# Overige Engelse "<iets> cheese" (meestal een land of streek, of "mixed milk") herhaalt wat al elders staat.
ENGLISH_REST = re.compile(r"[\w' -]+ cheese|[\w' -]+-cheese|cheese (from|in) .+|lijst van .+")

values = defaultdict(lambda: defaultdict(list))
for b in value_rows:
    v = labels(b)
    if not v[0]:
        continue
    lst = values[qid(b)][b['p']['value']]
    if v[0] not in [x[0] for x in lst]:
        lst.append(v)

details = {}
details_en = {}
names = defaultdict(set)
for b in base_rows:
    q = qid(b)
    get = lambda k: b.get(k, {}).get('value', '')
    for k in ('nlLabel', 'enLabel'):
        if get(k):
            names[norm(get(k))].add(q)
    v = values[q]
    d = {'q': q}
    e = {}
    unknown.clear()
    dnl, den = descriptions(get('nlDesc'), get('enDesc'))
    if unknown:
        missing_q[q] = next(iter(unknown))
    if dnl:
        d['d'] = dnl
    if den and den != dnl:
        e['d'] = den
    if get('nlwiki'):
        d['wp'] = ['nl', get('nlwiki')]
    elif get('enwiki'):
        d['wp'] = ['en', get('enwiki')]
    if get('enwiki') and get('nlwiki'):
        e['wp'] = ['en', get('enwiki')]
    types = []
    for t, t_en in v['t']:
        t = NL.get(t.lower(), t)
        if ENGLISH_REST.fullmatch(t.lower()) or t.lower().startswith('list of ') or t.lower() == 'traditional food':
            continue
        if norm(t) not in GENERIC and not REPEATS.fullmatch(norm(t)) and t not in [x[0] for x in types]:
            types.append((t, t_en))
    types = types[:3]
    # De maker (mk) en het keurmerk (c) blijven zoals ze zijn: namen vertalen we niet, keurmerken vertaalt de app.
    for key, vals in (('t', types), ('m', v['m'][:4]), ('o', v['o'][:3]), ('c', v['c'][:3]), ('n', v['n'][:2]),
                      ('s', v['s'][:2]), ('k', v['k'][:3]), ('mk', v['mk'][:2])):
        if vals:
            d[key] = [x[0] for x in vals]
            if key not in ('c', 'mk') and [x[1] for x in vals] != d[key]:
                e[key] = [x[1] for x in vals]
    if get('year') and get('year').lstrip('-').isdigit():
        d['y'] = int(get('year'))
    for key, src in (('ta', 'tasteatlas'), ('ea', 'eambrosia'), ('inao', 'inaoId'), ('w', 'website')):
        if get(src):
            d[key] = get(src)
    details[q] = d
    details_en[q] = e

out = {}
out_q = {}  # catalogId -> Q-nummer, voor de Engelse laag
for e in wikidata:
    d = details.get(e['id'][3:].upper())
    if d:
        out[e['id']] = d
        out_q[e['id']] = e['id'][3:].upper()
matched = 0
for e in curated:
    qs = names.get(norm(e['name']), set())
    if len(qs) != 1:
        continue
    q = next(iter(qs))
    lands = {norm(x) for pair in values[q]['land'] for x in pair}
    if e.get('country') and lands and norm(e['country']) not in lands:
        continue
    out[e['id']] = details[q]
    out_q[e['id']] = q
    matched += 1

# Kazen uit de Wikipedia-lijsten (scripts/lists): Wikidata-gegevens als ze een item hebben, anders het artikel;
# altijd de lijst waar ze uit komen, voor de naamsvermelding (CC BY-SA).
lists_extra = json.load(open('scripts/data/catalog-lists-extra.json'))
for cid, x in lists_extra.items():
    d = dict(details.get(x['q'], {})) if 'q' in x else {}
    if 'q' in x:
        out_q[cid] = x['q']
    if 'wp' in x and 'wp' not in d:
        d['wp'] = x['wp']
    d['src'] = x['src']
    out[cid] = d

# Alleen bewaren wat meer zegt dan wat de catalogus al weet.
out = {k: v for k, v in out.items() if len([f for f in v if f != 'q']) > 0}

# Handmatig: de enige "kaas" zonder melk. x = extra feitjes [label, tekst].
out['pindakaas'] = {
    'q': 'Q147651', 'd': "smeerbaar broodbeleg van fijn gemalen pinda's", 'wp': ['nl', 'Pindakaas'],
    't': ['broodbeleg', 'geen kaas'], 'm': ["pinda's"],
    'x': [['Waarom kaas?', 'Pindaboter mocht het niet heten: de Boterwet hield "boter" voor zuivel. Calvé bracht het in 1948 daarom als pindakaas op de markt.']],
}
# Lijstkazen zonder stijl of melkdier: aanvullen uit de Wikidata-kenmerken, als die eenduidig zijn.
STYLE_OF = [('blauw', r'blauw'), ('gewassen-korst', r'gewassen korst|roodflora'), ('witte-korst', r'witschimmel|witte korst'),
            ('vers', r'verse kaas|wei-kaas|wrongel'), ('hard', r'harde kaas|verhitte geperste|alpenkaas'), ('halfhard', r'halfharde|halfzachte|geperste kaas')]
MILK_OF = {'koemelk': 'koe', 'geitenmelk': 'geit', 'schapenmelk': 'schaap', 'buffelmelk': 'buffel'}
lists_cat = json.load(open('src/data/catalog-lists.json'))
filled = 0
for e in lists_cat:
    d = out.get(e['id'], {})
    if 'style' not in e and d.get('t'):
        hits = {st for st, rx in STYLE_OF if any(re.search(rx, t.lower()) for t in d['t'])}
        if len(hits) == 1: e['style'] = hits.pop(); filled += 1
    if 'milkAnimal' not in e and d.get('m'):
        animals = {MILK_OF[m] for m in d['m'] if m in MILK_OF}
        if len(animals) == 1: e['milkAnimal'] = animals.pop(); filled += 1
        elif len(animals) > 1: e['milkAnimal'] = 'gemengd'; filled += 1
with open('src/data/catalog-lists.json', 'w') as fh:
    fh.write('[\n' + ',\n'.join('  ' + json.dumps(e, ensure_ascii=False, separators=(',', ':')) for e in lists_cat) + '\n]\n')
print(filled, 'stijlen en melkdieren aangevuld bij lijstkazen')

with open('src/data/catalog-details.json', 'w') as fh:
    json.dump(out, fh, ensure_ascii=False, separators=(',', ':'), sort_keys=True)

# De Engelse laag: alleen wat in het Engels anders is.
out_en = {cid: details_en[q] for cid, q in out_q.items() if cid in out and details_en.get(q)}
out_en['pindakaas'] = {
    'd': 'spread made from finely ground peanuts', 'wp': ['en', 'Peanut butter'], 't': ['spread', 'not a cheese'], 'm': ['peanuts'],
    'x': [['Why “cheese”?', 'In Dutch it is called pindakaas, “peanut cheese”: the Dutch butter law reserved “butter” for dairy, so Calvé launched it under that name in 1948.']],
}
with open('src/data/catalog-details-en.json', 'w') as fh:
    json.dump(out_en, fh, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
print(len(out_en), 'kazen met Engelse teksten')
used = {missing_q[q] for cid, q in out_q.items() if cid in out and q in missing_q}
if used:
    print(len(used), 'Engelse omschrijvingen zonder vertaling (vul scripts/data/omschrijvingen-nl.json aan):')
    for m in sorted(used):
        print('  ', m)
print(len(out), 'kazen met extra gegevens;', matched, 'handmatige kazen gekoppeld;',
      sum('wp' in v for v in out.values()), 'met Wikipedia-artikel')
