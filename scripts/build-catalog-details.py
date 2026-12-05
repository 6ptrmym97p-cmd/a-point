"""Extra kenmerken per kaas uit Wikidata (CC0): soort, melk, herkomst, keurmerk, vorm, links en Wikipedia-artikel.

Gebruik:
  python3 scripts/build-catalog-details.py <base.json> <values.json>
met de uitkomst van scripts/wikidata-details-base.rq en scripts/wikidata-details-values.rq.
Schrijft src/data/catalog-details.json: { catalogId: { q, d, wp, t, m, o, c, n, s, k, mk, y, ta, ea, inao, w } }.

Wikidata-kazen koppelen we via hun Q-nummer. Handmatige kazen alleen als naam én land overeenkomen
en de naam niet bij meerdere Wikidata-items hoort; liever niets dan iets verkeerds.
"""
import json, re, sys, unicodedata
from collections import defaultdict

base_rows = json.load(open(sys.argv[1]))['results']['bindings']
value_rows = json.load(open(sys.argv[2]))['results']['bindings']
curated = json.load(open('src/data/catalog.json'))
wikidata = json.load(open('src/data/catalog-wikidata.json'))


def norm(s):
    s = unicodedata.normalize('NFD', s or '')
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = re.sub(r'\s*\((cheese|kaas|fromage|formaggio|queso)\)$', '', s.lower())
    s = re.sub(r'\s+(cheese|pdo|dop|aop|aoc|pat)$', '', s)
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def qid(b):
    return b['item']['value'].rsplit('/', 1)[1]


def label(b, nl='vnl', en='ven'):
    v = b.get(nl, b.get(en, {})).get('value', '')
    return '' if re.fullmatch(r'Q\d+', v) else v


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
    v = label(b)
    if not v:
        continue
    lst = values[qid(b)][b['p']['value']]
    if v not in lst:
        lst.append(v)

details = {}
names = defaultdict(set)
for b in base_rows:
    q = qid(b)
    get = lambda k: b.get(k, {}).get('value', '')
    for k in ('nlLabel', 'enLabel'):
        if get(k):
            names[norm(get(k))].add(q)
    v = values[q]
    d = {'q': q}
    desc = get('nlDesc') or get('enDesc')
    if desc and norm(desc) not in GENERIC:
        d['d'] = desc
    if get('nlwiki'):
        d['wp'] = ['nl', get('nlwiki')]
    elif get('enwiki'):
        d['wp'] = ['en', get('enwiki')]
    types = []
    for t in v['t']:
        t = NL.get(t.lower(), t)
        if ENGLISH_REST.fullmatch(t.lower()):
            continue
        if norm(t) not in GENERIC and not REPEATS.fullmatch(norm(t)) and t not in types:
            types.append(t)
    types = types[:3]
    for key, vals in (('t', types), ('m', v['m'][:4]), ('o', v['o'][:3]), ('c', v['c'][:3]), ('n', v['n'][:2]),
                      ('s', v['s'][:2]), ('k', v['k'][:3]), ('mk', v['mk'][:2])):
        if vals:
            d[key] = vals
    if get('year') and get('year').lstrip('-').isdigit():
        d['y'] = int(get('year'))
    for key, src in (('ta', 'tasteatlas'), ('ea', 'eambrosia'), ('inao', 'inaoId'), ('w', 'website')):
        if get(src):
            d[key] = get(src)
    details[q] = d

out = {}
for e in wikidata:
    d = details.get(e['id'][3:].upper())
    if d:
        out[e['id']] = d
matched = 0
for e in curated:
    qs = names.get(norm(e['name']), set())
    if len(qs) != 1:
        continue
    q = next(iter(qs))
    lands = {norm(x) for x in values[q]['land']}
    if e.get('country') and lands and norm(e['country']) not in lands:
        continue
    out[e['id']] = details[q]
    matched += 1

# Alleen bewaren wat meer zegt dan wat de catalogus al weet.
out = {k: v for k, v in out.items() if len(v) > 1}

# Handmatig: de enige "kaas" zonder melk. x = extra feitjes [label, tekst].
out['pindakaas'] = {
    'q': 'Q147651', 'd': "smeerbaar broodbeleg van fijn gemalen pinda's", 'wp': ['nl', 'Pindakaas'],
    't': ['broodbeleg', 'geen kaas'], 'm': ["pinda's"],
    'x': [['Waarom kaas?', 'Pindaboter mocht het niet heten: de Boterwet hield "boter" voor zuivel. Calvé bracht het in 1948 daarom als pindakaas op de markt.']],
}
with open('src/data/catalog-details.json', 'w') as fh:
    json.dump(out, fh, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
print(len(out), 'kazen met extra gegevens;', matched, 'handmatige kazen gekoppeld;',
      sum('wp' in v for v in out.values()), 'met Wikipedia-artikel')
