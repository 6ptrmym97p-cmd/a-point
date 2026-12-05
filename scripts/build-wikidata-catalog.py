import json, re, sys, unicodedata

src, curated_path, out_path = sys.argv[1:4]
rows = json.load(open(src))['results']['bindings']
curated = json.load(open(curated_path))

def norm(s):
    s = unicodedata.normalize('NFD', s)
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]+', ' ', s.lower()).strip()

def slug(s):
    return norm(s).replace(' ', '-')

seen = {norm(c['name']) for c in curated}
EXCLUDE = {'cheese spread', 'processed cheese', 'industrial cheese', 'trademark', 'brand', 'type of cheese', 'cheese dish', 'dish', 'food', 'cheese product', 'analogue cheese'}
STYLE = [
    ('blauw', {'blue cheese'}),
    ('gewassen-korst', {'washed-rind cheese'}),
    ('witte-korst', {'white mold-rind cheese', 'bloomy-rind cheese'}),
    ('vers', {'fresh cheese', 'cream cheese'}),
    ('hard', {'pressed cooked cheese', 'Granular cheese', 'hard cheese'}),
    ('halfhard', {'pressed uncooked cheese', 'semi-hard cheese'}),
]
MILK = {"cow's milk": 'koe', "cow's-milk cheese": 'koe', 'sheep milk': 'schaap', 'sheep milk cheese': 'schaap',
        'goat milk': 'geit', 'goat cheese': 'geit', 'water buffalo milk': 'buffel', 'buffalo milk': 'buffel'}

out = []
for r in rows:
    get = lambda k: r.get(k, {}).get('value', '')
    if get('hasSub'):
        continue  # een categorie (bv. "pecorino"), geen kaas
    types = set(filter(None, get('types').split('|')))
    if types & EXCLUDE:
        continue
    name = get('nl') or get('en')
    if not name or re.fullmatch(r'Q\d+', name):
        continue
    name = re.sub(r'\s*\((cheese|kaas|fromage|formaggio|queso)\)$', '', name, flags=re.I)
    name = re.sub(r'\s+(cheese|PAT|DOP|AOP|AOC|PDO)$', '', name, flags=re.I).strip()
    name = name[0].upper() + name[1:]
    key = norm(name)
    if not key or key in seen:
        continue
    seen.add(key)
    e = {'id': 'wd-' + get('item').rsplit('/', 1)[1].lower(), 'name': name}
    country = get('countryNl') or get('countryEn')
    if country:
        e['country'] = country
    regions = [x for x in get('regions').split('|') if x]
    if len(regions) == 1:
        e['region'] = regions[0]
    animals = {MILK[x] for x in types | set(get('mats').split('|')) if x in MILK}
    if 'mixed milk cheese' in types or len(animals) > 1:
        e['milkAnimal'] = 'gemengd'
    elif len(animals) == 1:
        e['milkAnimal'] = animals.pop()
    styles = [s for s, keys in STYLE if types & keys]
    if len(styles) == 1:
        e['style'] = styles[0]
    if country == 'Nederland' and re.search(r'gouda|boerenkaas', key):
        e['isGouda'] = True
    out.append(e)

out.sort(key=lambda e: norm(e['name']))
with open(out_path, 'w') as f:
    f.write('[\n' + ',\n'.join('  ' + json.dumps(e, ensure_ascii=False) for e in out) + '\n]\n')
print(len(out), 'kazen uit Wikidata')
from collections import Counter
print(Counter(e.get('country') for e in out).most_common(12))
print(sum('style' in e for e in out), 'met stijl;', sum('milkAnimal' in e for e in out), 'met melkdier')
