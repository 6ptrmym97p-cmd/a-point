"""Koppelt Wikidata-foto's (P18, Wikimedia Commons) aan de catalogus, met maker en licentie.

Gebruik: python3 scripts/build-catalog-images.py <wikidata-images.json>
   of:   python3 scripts/build-catalog-images.py --aanvullen   (alleen foto's van de lijstkazen toevoegen)
Schrijft src/data/catalog-images.json: { catalogId: { f: bestandsnaam, a: maker, l: licentie } }.
"""
import html, json, re, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request
from fotomakers import naam_maker  # noqa: E402 (scripts/fotomakers.py)

src = sys.argv[1]
add_only = src == '--aanvullen'
rows = [] if add_only else json.load(open(src))['results']['bindings']
curated = json.load(open('src/data/catalog.json'))
wikidata = json.load(open('src/data/catalog-wikidata.json')) + json.load(open('src/data/catalog-wikidata-meer.json'))

def norm(s):
    s = unicodedata.normalize('NFD', s)
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = re.sub(r'\s*\((cheese|kaas)\)$', '', s.lower())
    s = re.sub(r'\s+(cheese|pdo|dop|aop|aoc|pat)$', '', s)
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()

by_qid, by_name = {}, {}
for r in rows:
    qid = r['item']['value'].rsplit('/', 1)[1].lower()
    file = urllib.parse.unquote(r['image']['value'].rsplit('/', 1)[1])
    by_qid[qid] = file
    for k in ('nl', 'en'):
        if k in r:
            by_name.setdefault(norm(r[k]['value']), file)

files = {}
for e in wikidata:
    f = by_qid.get(e['id'][3:])
    if f:
        files[e['id']] = f
def plausible(name, file):
    """Naam-matches kunnen naast zitten (Herve → Remoudou): eis een gedeeld woord in de bestandsnaam."""
    words = [w for w in norm(name).split() if len(w) >= 3]
    return any(w in norm(file) for w in words)

for e in curated:
    f = by_name.get(norm(e['name']))
    if f and plausible(e['name'], f):
        files[e['id']] = f
# Kazen uit de Wikipedia-lijsten: de foto hoort bij hun eigen Wikidata-item, dus geen naamcontrole nodig.
lists = {e['id'] for e in json.load(open('src/data/catalog-lists.json'))}
for cid, x in json.load(open('scripts/data/catalog-lists-extra.json')).items():
    if 'img' in x and cid in lists and cid not in files:
        files[cid] = x['img']
# Sommige Wikidata-items tonen het klooster of de streek in plaats van de kaas.
NOT_CHEESE = re.compile(r'abbaye|abbey|abdij|church|eglise|portal|contour|counties|\.svg$', re.I)
files = {cid: f for cid, f in files.items() if not NOT_CHEESE.search(norm(f).replace(' ', '.') + ('.svg' if f.lower().endswith('.svg') else ''))
         or re.search(r'fromage|cheese|kaas', f, re.I)}
print(len(files), 'kazen met een foto;', sum(k in files for k in (e['id'] for e in curated)), 'uit de handmatige lijst')

def strip(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', s or ''))).strip()

def fetch(query, tries=6):
    for attempt in range(tries):
        req = urllib.request.Request('https://commons.wikimedia.org/w/api.php', data=query.encode(),
                                     headers={'User-Agent': 'a-point-catalog/1.0 (open-source cheese app)'})
        try:
            return json.load(urllib.request.urlopen(req, timeout=60))
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == tries - 1:
                raise
            wait = int(e.headers.get('Retry-After') or 0) or 5 * (attempt + 1)
            print('even wachten', wait, 's')
            time.sleep(wait)

meta = {}
unique = sorted(set(files.values()))
for i in range(0, len(unique), 50):
    titles = '|'.join('File:' + f for f in unique[i:i + 50])
    q = urllib.parse.urlencode({'action': 'query', 'titles': titles, 'prop': 'imageinfo', 'iiprop': 'extmetadata',
                                'iiextmetadatafilter': 'Artist|LicenseShortName', 'format': 'json', 'formatversion': '2'})
    data = fetch(q)
    norm_map = {n['to']: n['from'] for n in data['query'].get('normalized', [])}
    for p in data['query']['pages']:
        info = (p.get('imageinfo') or [{}])[0].get('extmetadata', {})
        lic = strip(info.get('LicenseShortName', {}).get('value'))
        if not lic:
            continue
        title = norm_map.get(p['title'], p['title'])[5:]
        meta[title.replace(' ', '_')] = {'a': naam_maker(strip(info.get('Artist', {}).get('value'))), 'l': lic}
    time.sleep(2)

out = json.load(open('src/data/catalog-images.json')) if add_only else {}
for cid, f in files.items():
    m = meta.get(f.replace(' ', '_'))
    if m:
        out[cid] = {'f': f.replace(' ', '_'), **m}
# Handmatig: pindakaas staat niet als kaas in Wikidata.
out['pindakaas'] = {'f': 'PeanutButter.jpg', 'a': 'PiccoloNamek at English Wikipedia', 'l': 'CC BY-SA 3.0'}
with open('src/data/catalog-images.json', 'w') as fh:
    json.dump(out, fh, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
print(len(out), 'foto\'s met licentie opgeslagen')
