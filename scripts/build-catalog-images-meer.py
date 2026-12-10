"""Zoekt foto's voor kazen die er nog geen hebben, en vult src/data/catalog-images.json aan.

Gebruik: python3 scripts/build-catalog-images-meer.py [--zoeken] [--zonder-wikipedia]
Kandidaten, in deze volgorde (alleen vrije bestanden op Wikimedia Commons, met maker en licentie):
1. Wikidata: de foto van het item (P18), opnieuw opgehaald, want Wikidata groeit.
2. De hoofdfoto van het Wikipedia-artikel over de kaas, in elke taal waarin dat artikel bestaat
   (pageimages, alleen vrije bestanden), Nederlands en Engels eerst.
3. De Commons-categorie van de kaas (P373).
4. Alleen met --zoeken: zoeken op Commons naar de naam.
Een kandidaat telt alleen als het echt om kaas gaat: het bestand staat in een kaascategorie op Commons of heeft
'kaas' (in een van de talen) in de naam. Bij 2-4 moet bovendien een woord uit de kaasnaam in de bestandsnaam staan;
bij 4 alle woorden. Kaarten, logo's, vlaggen, gebouwen, markten en gerechten-van-iets-anders vallen af.
IMAGES_LOG=pad.json schrijft per kaas het gekozen bestand en de bron weg, om na te lopen.
"""
import html, json, os, re, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request
from fotomakers import naam_maker  # noqa: E402 (scripts/fotomakers.py)

UA = {'User-Agent': 'a-point-catalog/1.0 (open-source cheese app)'}
SEARCH = '--zoeken' in sys.argv
# Zonder de Wikipedia-artikelen: alleen Wikidata en Commons.
NO_WIKIPEDIA = '--zonder-wikipedia' in sys.argv


def norm(s):
    s = unicodedata.normalize('NFD', s or '')
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = s.replace('ø', 'o').replace('æ', 'ae').replace('ß', 'ss')
    return re.sub(r'[^a-z0-9]+', ' ', s.lower()).strip()


def api(url, params, tries=8):
    body = urllib.parse.urlencode({**params, 'format': 'json', 'formatversion': '2'}).encode()
    for attempt in range(tries):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, data=body, headers=UA), timeout=60))
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or attempt == tries - 1:
                raise
            wait = int(e.headers.get('Retry-After') or 0) or 5 * (attempt + 1)
            print('  even wachten', wait, 's', flush=True)
            time.sleep(wait)
        except (urllib.error.URLError, TimeoutError):
            if attempt == tries - 1:
                raise
            time.sleep(5)


BAD = re.compile(r'(map|locator|location|karte|carte|mapa|kaart|comuni|logo|flag|vlag|drapeau|bandiera|bandera|coat.of.arms|wappen|blason|'
                 r'stemma|escudo|wapen|icon|symbol|emblem|seal|signature|church|kerk|eglise|chiesa|iglesia|kirche|castle|kasteel|chateau|'
                 r'castello|abbaye|abbey|abdij|abtei|kloster|monaster|panorama|skyline|town.hall|rathaus|mairie|municipio|aerial|luchtfoto|'
                 r'nessuna.immagine|no.image|placeholder|recipe|manuscript|bundesarchiv|supermar|market|mercado|markt|advert|aviso|'
                 r'landscape|plateau|reserve|rezervat|street|straat|geograph|headquarters|\btower\b|\broad\b|\blane\b|place.du|'
                 # Schilderijen, gerechten en dingen die geen kaas zijn
                 r'still.life|claesz|bonvin|decamps|painting|schilderij|salad|sandwich|nachos|gnocchi|galette|\btarta?\b|soft.serve|'
                 r'cake|\broast|\bsnack|trophy|trofee|display|counter|logitip|logotip|erinnerungstafel|gedenk|plaque|\bgala\b)', re.I)
# Met de hand nagekeken en afgekeurd: wel 'kaas' in naam of categorie, maar niet de bedoelde kaas.
AFGEKEURD = {
    'Bolle_med_ost_(4737603955).jpg', 'Malga_Mondifrà_-_Spressa_-_Preparant_el_foc.JPG', 'Cheese_head_with_moose_(6711826565).jpg',
    'A_Goat_Milk_Cheeses_at_City_Super_in_Causeway_Bay.jpg', 'Forme_siciliane_in_vimini_per_formaggi_pecorini.jpg',
    'Sýr_s_bílou_plísní.jpg', 'Cjalsons.jpg', 'Bolle_med_rygeost_(5080938528).jpg', '6oGastronomica01.JPG', 'Cauliflower-cheese.jpg', 'Cheese_24_bg_051306.jpg', 'Passendale_-_Stichters_Kaasmakerij.jpg',
    'Cheeses._Gorgonzola_Double_Gloucester_Koboko_Parmesan_Dutch_Roquefort_Sc',  # begin van een lange naam: algemene kaasplank
}
# Foto van een verwante kaas onder een andere naam: alleen voor die andere kaas goed.
NIET_VOOR = {('pecorino di picinisco', 'Pecorino_Rosso_Volterrano_one_Quarter_on_whole_TOTAL.jpg')}
GOOD_EXT = re.compile(r'\.(jpe?g|png|webp)$', re.I)
CHEESE = re.compile(r'chees|fromag|formagg|queso|queij|formatge|kase|kaese|kaas|sajt|juust|\bost\b|\bsir\b|\bser\b|\bsyr|peynir|tyri|'
                    r'brinza|bryndza|ricotta|mozzarell|pecorino|caciocavallo|tomme|brie\b|feta\b|paneer|curd|wrongel|latticin|lacteo|dairy')
# Woorden die niets zeggen over welke kaas het is.
GENERIC = set('cheese kaas queso fromage formaggio formatge queijo kase ser sir sajt juust ost de di del della dei du des la le les el '
              'van het the of and en et y e smoked fresh fresco fresca frais affine aged old young jong oud alpe alpage alp blue blauw '
              'bleu white red rood goat geit sheep schaap cow koe traditional tradizionale cream crema'.split())


def usable(file):
    if not file or not GOOD_EXT.search(file) or BAD.search(norm(file).replace(' ', '.')):
        return False
    f = file.replace(' ', '_')
    return not any(f == x or f.startswith(x) for x in AFGEKEURD)


def name_words(name):
    return [w for w in norm(name).split() if len(w) >= 4 and w not in GENERIC]


catalog = []
for f in ('catalog', 'catalog-makers', 'catalog-wikidata', 'catalog-wikidata-meer', 'catalog-lists'):
    catalog += json.load(open(f'src/data/{f}.json'))
details = json.load(open('src/data/catalog-details.json'))
images = json.load(open('src/data/catalog-images.json'))
todo = [e for e in catalog if e['id'] not in images and e['id'] != 'pindakaas']
names = {e['id']: e['name'] for e in todo}
print(len(todo), 'kazen zonder foto', flush=True)

cands = {}  # catalogId -> [(rang, bestand, bron)]


def add(cid, rank, file, route):
    if usable(file) and (norm(names[cid]), file.replace(' ', '_')) not in NIET_VOOR:
        cands.setdefault(cid, []).append((rank, file.replace(' ', '_'), route))


# Wikidata: P18, artikelen in alle talen, Commons-categorie.
by_q = {}
for e in todo:
    q = details.get(e['id'], {}).get('q') or (e['id'][3:].upper() if e['id'].startswith('wd-') else None)
    if q:
        by_q.setdefault(q, []).append(e['id'])
entities = {}
qs = sorted(by_q)
for i in range(0, len(qs), 50):
    entities.update(api('https://www.wikidata.org/w/api.php', {'action': 'wbgetentities', 'ids': '|'.join(qs[i:i + 50]), 'props': 'sitelinks|claims'}).get('entities', {}))
    time.sleep(1)
print(len(entities), 'Wikidata-items', flush=True)


def claim(ent, prop):
    for c in ent.get('claims', {}).get(prop, []):
        v = c.get('mainsnak', {}).get('datavalue', {}).get('value')
        if isinstance(v, str):
            return v


for q, ent in entities.items():
    for cid in by_q.get(q, []):
        add(cid, 0, claim(ent, 'P18'), 'wikidata')

ORDER = ['nl', 'en', 'fr', 'it', 'de', 'es', 'pt', 'ca', 'el', 'pl', 'cs', 'sk', 'hu', 'sv', 'da', 'no', 'fi', 'tr', 'ro', 'bg', 'sr', 'hr', 'sl', 'ru', 'uk', 'eu', 'gl', 'oc']
wants = {}  # taal -> {titel: [catalogId]}
for q, ent in entities.items():
    for site, link in ent.get('sitelinks', {}).items():
        m = re.fullmatch(r'([a-z_]+)wiki', site)
        if m and m.group(1) not in ('commons', 'species', 'wikidata', 'meta', 'simple'):
            wants.setdefault(m.group(1).replace('_', '-'), {}).setdefault(link['title'], []).extend(by_q[q])
for e in todo:
    d = details.get(e['id'], {})
    if 'q' not in d and d.get('wp'):
        wants.setdefault(d['wp'][0], {}).setdefault(d['wp'][1], []).append(e['id'])
langs = [] if NO_WIKIPEDIA else sorted(wants, key=lambda l: ORDER.index(l) if l in ORDER else len(ORDER))
for li, lang in enumerate(langs):
    titles = sorted(wants[lang])
    for i in range(0, len(titles), 50):
        try:
            data = api(f'https://{lang}.wikipedia.org/w/api.php', {'action': 'query', 'prop': 'pageimages', 'piprop': 'name', 'pilicense': 'free',
                                                                  'redirects': 1, 'titles': '|'.join(titles[i:i + 50])})
        except Exception as ex:
            print('  overgeslagen', lang, ex)
            continue
        back = {}
        for n in data.get('query', {}).get('normalized', []) + data.get('query', {}).get('redirects', []):
            back[n['to']] = back.get(n['from'], n['from'])
        for p in data.get('query', {}).get('pages', []):
            for cid in wants[lang].get(back.get(p['title'], p['title']), []):
                add(cid, 1 + li, p.get('pageimage'), 'wikipedia-' + lang)
        time.sleep(0.3)
print('artikelen klaar', flush=True)

for q, ent in entities.items():
    cat = claim(ent, 'P373')
    if not cat or any(cands.get(cid) for cid in by_q[q]):
        continue
    data = api('https://commons.wikimedia.org/w/api.php', {'action': 'query', 'list': 'categorymembers', 'cmtitle': 'Category:' + cat, 'cmtype': 'file', 'cmlimit': 20})
    for k, m in enumerate(data.get('query', {}).get('categorymembers', [])):
        for cid in by_q[q]:
            add(cid, 100 + k, m['title'][5:], 'commons-categorie')
    time.sleep(0.3)
print('categorieën klaar', flush=True)

if SEARCH:
    left = [e for e in todo if not cands.get(e['id']) and name_words(e['name'])]
    print(len(left), 'kazen om op Commons te zoeken', flush=True)
    for n, e in enumerate(left):
        try:
            data = api('https://commons.wikimedia.org/w/api.php', {'action': 'query', 'list': 'search', 'srnamespace': 6, 'srlimit': 8,
                                                                   'srsearch': f'{e["name"]} cheese', 'srwhat': 'text'})
        except Exception as ex:
            print('  overgeslagen', e['name'], ex)
            continue
        for k, hit in enumerate(data.get('query', {}).get('search', [])):
            f = hit['title'][5:]
            if all(w in norm(f) for w in name_words(e['name'])):
                add(e['id'], 200 + k, f, 'commons-zoeken')
        if n % 100 == 0:
            print(' ', n, 'gezocht', flush=True)
        time.sleep(0.4)


# Maker, licentie en categorieën van Commons; lokale uploads (niet op Commons) vallen af.
def strip(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', s or ''))).strip()


meta, cats = {}, {}
unique = sorted({f for cs in cands.values() for _, f, _ in cs})
print(len(unique), 'kandidaat-bestanden nakijken', flush=True)
for i in range(0, len(unique), 50):
    data = api('https://commons.wikimedia.org/w/api.php', {'action': 'query', 'titles': '|'.join('File:' + f for f in unique[i:i + 50]),
                                                           'prop': 'imageinfo|categories', 'iiprop': 'extmetadata', 'clshow': '!hidden', 'cllimit': 'max',
                                                           'iiextmetadatafilter': 'Artist|LicenseShortName'})
    back = {n['to']: n['from'] for n in data['query'].get('normalized', [])}
    for p in data['query']['pages']:
        if p.get('missing'):
            continue
        title = back.get(p['title'], p['title'])[5:].replace(' ', '_')
        info = (p.get('imageinfo') or [{}])[0].get('extmetadata', {})
        lic = strip(info.get('LicenseShortName', {}).get('value'))
        if lic and not re.search(r'fair use|non-free', lic, re.I):
            meta[title] = {'a': naam_maker(strip(info.get('Artist', {}).get('value'))), 'l': lic}
        cats.setdefault(title, []).extend(norm(c['title'][9:]) for c in p.get('categories', []))
    time.sleep(1)


def is_cheese(f):
    return bool(CHEESE.search(norm(f))) or any(CHEESE.search(c) for c in cats.get(f, []))


def names_it(cid, f, route):
    if route == 'wikidata':
        return True
    words = name_words(names[cid])
    if route == 'commons-zoeken':
        return bool(words) and all(w in norm(f) for w in words)
    hay = norm(f) + ' ' + ' '.join(cats.get(f, []))
    return any(w in hay for w in words)


chosen = {}
for cid, cs in cands.items():
    for _, f, route in sorted(cs):
        if f in meta and is_cheese(f) and names_it(cid, f, route):
            chosen[cid] = (f, route)
            break
for cid, (f, _) in chosen.items():
    images[cid] = {'f': f, **meta[f]}
with open('src/data/catalog-images.json', 'w') as fh:
    json.dump(images, fh, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
routes = {}
for _, r in chosen.values():
    routes[r.split('-')[0]] = routes.get(r.split('-')[0], 0) + 1
print(len(chosen), "foto's toegevoegd", routes, ';', len(images), 'kazen met een foto')
if os.environ.get('IMAGES_LOG'):
    json.dump({cid: [names[cid], f, r] for cid, (f, r) in chosen.items()}, open(os.environ['IMAGES_LOG'], 'w'), ensure_ascii=False, indent=0)
