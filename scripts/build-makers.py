"""Bouwt de makerslaag: src/data/makers.json, src/data/makers-eu.json en src/data/catalog-makers.json.

Gebruik: python3 scripts/build-makers.py [osm.json]
Bronnen:
- scripts/data/makers-nl.json: handmatige Nederlandse makers en hun kazen, elk met bron.
- src/data/catalog-lists.json + scripts/data/catalog-lists-extra.json: kazen uit de Wikipedia-lijsten; hun maker wordt 'makerId'.
- src/data/catalog-details.json: de fabrikant volgens Wikidata (P176) koppelt bekende kazen aan hun huis.
- scripts/data/cokz-makers.json: kaasmakers uit de openbare registers van erkende zuivelbedrijven van het COKZ
  (scripts/cokz-makers.py), voor wie nog niet in de handmatige lijst of OpenStreetMap staat.
- scripts/data/eu-makers.json: kaasmakers uit de lijsten van erkende zuivelbedrijven in TRACES (Europese Commissie),
  gekozen met scripts/traces-zuivel.py en scripts/eu-makers.py: alle EU-landen behalve Nederland, de EER-landen,
  Zwitserland en de kaasmakers onder de bedrijven die van buiten Europa zuivel naar de EU mogen leveren.
- osm.json (optioneel): uitkomst van scripts/osm-kaasmakers.overpass; die wordt bewaard in scripts/data/osm-makers.json
  (© OpenStreetMap-bijdragers, ODbL), zodat het script ook zonder nieuwe download werkt.
  Zonder provincie in de uitkomst: eerst scripts/osm-provincies.py (PDOK), dat 'addr:province' toevoegt.
"""
import json, re, sys, unicodedata

seed = json.load(open('scripts/data/makers-nl.json'))
lists = json.load(open('src/data/catalog-lists.json'))
extra = json.load(open('scripts/data/catalog-lists-extra.json'))


def norm(s):
    s = unicodedata.normalize('NFD', s or '')
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]+', ' ', s.lower()).strip()


GENERIC = r'\b(kaasboerderij|kaasmakerij|geitenkaasboerderij|zuivelboerderij|boerderij|kaas|cheese|farmhouse|farm|dairy|creamery|company|co|products|natural|organic|the|de|het)\b'


def key(name):
    return re.sub(r'\s+', ' ', re.sub(GENERIC, ' ', norm(name))).strip() or norm(name)


def slug(s):
    return norm(s).replace(' ', '-')[:48]


def kind_of(name):
    n = norm(name)
    if re.search(r'farm|boerderij|hoeve', n): return 'boerderij'
    return 'kaasmakerij'


makers, by_key = [], {}


def add_maker(m):
    # Eén schrijfwijze per provincie (PDOK geeft de Friese naam).
    if m.get('region') == 'Fryslân': m['region'] = 'Friesland'
    k = key(m['name'])
    if k in by_key:
        old = by_key[k]
        for f, v in m.items():
            if v and not old.get(f): old[f] = v
        return old
    m.setdefault('id', slug(m['name']))
    while any(x['id'] == m['id'] for x in makers):
        m['id'] += '-2'
    makers.append(m)
    by_key[k] = m
    return m


# 1. Handmatige Nederlandse makers
for m in seed['makers']:
    add_maker({**m, 'country': 'Nederland', 'src': 'handmatig'})

# 2. OpenStreetMap (Nederlandse kaasboerderijen en kaasmakerijen)
osm = []
if len(sys.argv) > 1:
    els = json.load(open(sys.argv[1]))['elements']
    province = None
    for e in els:
        t = e.get('tags', {})
        if e['type'] == 'area':
            province = re.sub(r'^(Provincie|Province of) ', '', t.get('name:nl') or t.get('name', ''))
            continue
        name = (t.get('name') or '').strip()
        n = norm(name)
        if not name or n in ('kaasmaker', 'kaasboerderij', 'kaasmakerij', 'kaas', 'boerderij'): continue
        if re.search(r'(straat|weg|pad|laan|plein|steeg)$', n): continue
        if t.get('tourism') in ('caravan_site', 'camp_site') or t.get('amenity') in ('vending_machine', 'restaurant', 'cafe') and 'kaas' not in n: continue
        cheese_name = re.search(r'kaas ?(boerderij|makerij|maker|hoeve|bedrijf)|geitenkaas|schapenkaas|zuivelboerderij', n)
        sells = re.search(r'cheese|kaas', (t.get('produce', '') + t.get('product', '')).lower())
        if not cheese_name and not (sells and t.get('shop') in ('farm', 'cheese') or t.get('craft')): continue
        if re.search(r'geraspte|vending|automaat', n): continue
        name = re.sub(r'^(Rustpunt|Bed & Breakfast|B&B) ', '', name)
        web = t.get('website') or t.get('contact:website')
        osm.append({'name': name, 'kind': 'zuivelbedrijf' if t.get('landuse') == 'industrial' or t.get('man_made') == 'works' else kind_of(name if cheese_name else 'boerderij'),
                    'place': t.get('addr:city') or t.get('addr:place'), 'region': t.get('addr:province') or province, 'country': 'Nederland',
                    'web': web if web and web.startswith('http') else None, 'osm': f"{e['type']}/{e['id']}", 'src': 'osm'})
    json.dump(osm, open('scripts/data/osm-makers.json', 'w'), ensure_ascii=False, indent=0)
else:
    try:
        osm = json.load(open('scripts/data/osm-makers.json'))
    except FileNotFoundError:
        pass
seen_osm = set()
for m in osm:
    k = (key(m['name']), m.get('place'))
    if k in seen_osm: continue
    seen_osm.add(k)
    add_maker({f: v for f, v in m.items() if v})

# 2b. COKZ-registers: erkende Nederlandse kaasmakers die nog niet bekend waren. Bestaat de naam al, dan vult het register
# hooguit een lege plaats of provincie aan; de bron van die maker blijft dezelfde.
try:
    cokz = json.load(open('scripts/data/cokz-makers.json'))['makers']
except FileNotFoundError:
    cokz = []
for m in cokz:
    m = {('erk' if f == 'cokz' else f): v for f, v in m.items()}
    if key(m['name']) in by_key:
        old = by_key[key(m['name'])]
        for f in ('place', 'region'):
            if not old.get(f): old[f] = m[f]
        continue
    add_maker({**m, 'country': 'Nederland', 'src': 'cokz'})

# 3. Makers uit de Wikipedia-lijsten (vooral Ierland en het Verenigd Koninkrijk)
for e in lists:
    e.pop('makerId', None)
    name = extra.get(e['id'], {}).get('maker')
    if not name: continue
    m = add_maker({'name': name, 'kind': kind_of(name), 'region': e.get('region'), 'country': e['country'], 'src': 'wikipedia'})
    e['makerId'] = m['id']

# 4. Fabrikant volgens Wikidata (P176, in catalog-details.json als 'mk'): zo hangen ook bekende kazen onder hun huis.
try:
    details = json.load(open('src/data/catalog-details.json'))
except FileNotFoundError:
    details = {}
known = {e['id']: e for e in json.load(open('src/data/catalog.json')) + json.load(open('src/data/catalog-wikidata.json'))
         + json.load(open('src/data/catalog-wikidata-meer.json'))}
COMPANY = r'group|groupe|\bsa\b|\bag\b|gmbh|foods|campina|lactalis|valio|\btine\b|arla|mleczarnia|kraft|bongrain|\bbel\b|cooperati|cooperati|zuivel'
for cid, d in sorted(details.items()):
    e = known.get(cid)
    if not e or not d.get('mk'):
        continue
    name = d['mk'][0]
    if norm(name) in ('agrarier', 'boer', 'farmer', 'kaasmaker'):
        continue
    m = add_maker({'name': name, 'kind': 'zuivelbedrijf' if re.search(COMPANY, norm(name)) else kind_of(name), 'country': e.get('country'), 'src': 'wikidata'})
    if cid not in m.setdefault('cat', []):
        m['cat'].append(cid)

# 5. Lijsten van erkende zuivelbedrijven (TRACES): kaasmakers in de andere EU-landen en daarbuiten. Een huis dat al bekend is uit
# hetzelfde land (of zonder land) krijgt hooguit plaats, regio en erkenningsnummer erbij; zijn bron blijft dezelfde.
# Een gelijke naam uit een ander land is een ander huis.
try:
    eu = json.load(open('scripts/data/eu-makers.json'))['makers']
except FileNotFoundError:
    eu = []
ids = {x['id'] for x in makers}
for m in eu:
    k = key(m['name'])
    old = by_key.get(k)
    if old and old.get('country') in (None, m['country']):
        for f in ('place', 'region', 'erk', 'country'):
            if not old.get(f) and m.get(f): old[f] = m[f]
        continue
    base, n = slug(m['name']), 1
    while (base if n == 1 else f'{base}-{n}') in ids: n += 1
    m = {'id': base if n == 1 else f'{base}-{n}', **m, 'src': 'traces'}
    ids.add(m['id'])
    makers.append(m)
    by_key.setdefault(k, m)

# Kazen van de handmatige makers
cheeses = []
for c in seed['cheeses']:
    cheeses.append({'country': 'Nederland', **c})

for m in makers:
    for f in [f for f, v in m.items() if v in (None, '')]:
        del m[f]
makers.sort(key=lambda m: norm(m['name']))
# De makers die alleen uit de EU-lijsten komen staan in een eigen bestand: de app laadt dat pas als het nodig is.
for path, part in (('src/data/makers.json', [m for m in makers if m['src'] != 'traces']),
                   ('src/data/makers-eu.json', [m for m in makers if m['src'] == 'traces'])):
    with open(path, 'w') as f:
        f.write('[\n' + ',\n'.join('  ' + json.dumps(m, ensure_ascii=False, separators=(',', ':')) for m in part) + '\n]\n')
with open('src/data/catalog-makers.json', 'w') as f:
    f.write('[\n' + ',\n'.join('  ' + json.dumps(c, ensure_ascii=False, separators=(',', ':')) for c in cheeses) + '\n]\n')
with open('src/data/catalog-lists.json', 'w') as f:
    f.write('[\n' + ',\n'.join('  ' + json.dumps(e, ensure_ascii=False, separators=(',', ':')) for e in lists) + '\n]\n')

from collections import Counter
print(len(makers), 'makers;', Counter(m['src'] for m in makers), Counter(m['country'] for m in makers).most_common(5))
print(len(cheeses), 'handmatige kazen;', sum('makerId' in e for e in lists), 'lijstkazen met maker')
