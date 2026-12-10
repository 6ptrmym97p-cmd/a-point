"""Kaasmakers uit de registers van het COKZ (Controle Orgaan Kwaliteitszaken), naar scripts/data/cokz-makers.json.

Gebruik: python3 scripts/cokz-makers.py
Elk zuivelbedrijf in Nederland moet erkend of geregistreerd zijn bij het COKZ. De registers (naam, handelsnaam, adres,
erkenningsnummer) zijn openbaar, maar zeggen niet wát een bedrijf maakt: er staan ook melkpoederfabrieken,
kaashandelaren en inpakkers in. Daarom kiest dit script met de hand, per erkenningsnummer, alleen bedrijven die zelf
kaas maken en waarvan de naam dat ook zegt (kaasboerderij, kaasmakerij, geitenkaas, schapenkaas en dergelijke), plus
een paar bekende speciaalkaasmakers uit het register van fabrieksmatige bereiders. Grote fabrieken (Goudse en
Leerdammer in bulk, smeerkaas, smeltkaas) en handelaren blijven weg.
Van elk bedrijf bewaren we alleen naam, soort, woonplaats en provincie; geen adres. De provincie en de schrijfwijze van
de woonplaats komen uit de PDOK Locatieserver (open overheidsdata), op postcode. build-makers.py leest het resultaat.
"""
import html, json, re, time, urllib.error, urllib.parse, urllib.request

REGISTERS = {
    'boerderij': 'https://cokz.nl/zuivel/register/register-erkende-boerderij-zuivelbedrijven/',
    'fabriek': 'https://cokz.nl/zuivel/register/register-erkende-zuivelbedrijven/',
}
UA = {'User-Agent': 'a-point-catalog-builder/1.0'}

# Erkenningsnummer → naam zoals de kaasliefhebber hem kent, en soort. Wie al in de makerslijst staat (handmatig of uit
# OpenStreetMap), staat hier niet: Captein, Speksnijder, Weenink, Booij, De Terschellinger en zo verder.
KIES = {
    # Register erkende boerderij-zuivelbedrijven: maken zelf kaas van eigen melk, of kleinschalig.
    'Z1006': ('Kaasboerderij Ravenswaard', 'boerderij'),
    'Z2404': ('Schep Kaasmakers', 'boerderij'),
    'Z1137': ('Kaasmakerij Nylander', 'kaasmakerij'),
    'Z1173': ('Kaasboerderij Berkhout', 'boerderij'),
    'Z1186': ('Kaasboerderij De Westplaat', 'boerderij'),
    'Z1201': ('Kaasboerderij Van Zeeburg', 'boerderij'),
    'Z1207': ('De Molkerei Geitenkaas', 'kaasmakerij'),
    'Z1213': ('Kaasboerderij Olieman', 'boerderij'),
    'Z1244': ('Kaas van Boer Slob', 'boerderij'),
    'Z1362': ('Kaasboerderij Houdycker', 'boerderij'),
    'Z1419': ('Schapenkaasboerderij Tusken Bosk en Mar', 'boerderij'),
    'Z1470': ('Kaasboerderij Doruvael', 'boerderij'),
    'Z1559': ('Kaasmakerij Oosterwolde', 'kaasmakerij'),
    'Z1593': ('Kaasboerderij Verweij', 'boerderij'),
    'Z1672': ('Kaasboerderij De Vliethoeve', 'boerderij'),
    'Z1728': ('Kaasboerderij De Kopermolen', 'boerderij'),
    'Z1733': ('Kaasboerderij Justa', 'boerderij'),
    'Z1757': ('Geitenkaasmakerij De Bokkesprong', 'kaasmakerij'),
    'Z1863': ('Kaasboerderij Elizabethhoeve', 'boerderij'),
    'Z1930': ('Kaasmakerij Utopia', 'kaasmakerij'),
    'Z2045': ('Kaasboerderij Poldergenot', 'boerderij'),
    'Z2054': ('Kaasboerderij Mariekerke', 'boerderij'),
    'Z2100': ('Kaasboerderij Bennesse', 'boerderij'),
    'Z2131': ('Kaasboerderij Langelaan', 'boerderij'),
    'Z2157': ('P&M Kaasmakerij', 'kaasmakerij'),
    'Z2182': ('Erfkazer', 'kaasmakerij'),
    'Z2200': ('Stassen Kaas', 'kaasmakerij'),
    'Z2225': ('De Kaastobbe', 'boerderij'),
    'Z2239': ('Kaas- en Zuivelboerderij De Diervoort', 'boerderij'),
    'Z2262': ('Kaasmakerij Buurvrouw Durkje', 'kaasmakerij'),
    'Z2264': ('Ebla Kaas', 'kaasmakerij'),
    'Z2308': ('Alhasan Kaas', 'kaasmakerij'),
    'Z2315': ('Syrische Kaas Nederland', 'kaasmakerij'),
    'Z2319': ('Almuluk Kaas', 'kaasmakerij'),
    'Z2340': ('De Kaasmeesters', 'kaasmakerij'),
    'Z2372': ('Dijkgoud Kaas', 'boerderij'),
    'Z2376': ('In Petto Kaasmakerij', 'kaasmakerij'),
    'Z2445': ('De Kaasheuvel', 'boerderij'),
    'Z4161': ('Mierkaas', 'kaasmakerij'),
    'Z4172': ('Kaasmakerij De Kiefte', 'kaasmakerij'),
    # Register erkende zuivelbedrijven: speciaalkaasmakers tussen de fabrieken.
    'Z1366': ('Kaasmakerij Henri Willig', 'kaasmakerij'),
    'Z0022': ('Rouveen Kaasspecialiteiten', 'zuivelbedrijf'),
    'Z1466': ('Bastiaansen Kaasspecialiteiten', 'kaasmakerij'),
    'Z1667': ('Kaasmakerij Özgazi', 'kaasmakerij'),
}


# Waar het register niet klopt met de postcodetabel (bv. een tikfout in de postcode).
HERSTEL = {
    'Z2315': {'place': 'Berkel en Rodenrijs', 'region': 'Zuid-Holland'},
}


def fetch(url):
    for poging in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read().decode('utf-8', 'replace')
        except urllib.error.URLError as ex:
            print('opnieuw na fout:', url, ex)
            time.sleep(2 ** poging * 3)
    raise SystemExit(f'{url} lukt niet')


def rows(url):
    page = fetch(url)
    datum = re.search(r'Datum (\d+ \w+ \d{4})', page)
    out = []
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', page, flags=re.S):
        cells = [html.unescape(re.sub(r'<[^>]+>', '', c)).strip() for c in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', tr, flags=re.S)]
        if len(cells) == 6 and cells[5] and not cells[5].startswith('Erkenning'):
            out.append(dict(zip(['naam', 'handelsnaam', 'adres', 'postcode', 'plaats', 'nummer'], cells)))
    return out, datum.group(1) if datum else None


def pdok(postcode):
    q = urllib.parse.urlencode({'q': postcode.replace(' ', ''), 'fq': 'type:postcode', 'rows': 1, 'fl': 'provincienaam,woonplaatsnaam'})
    req = urllib.request.Request('https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?' + q, headers=UA)
    for poging in range(4):
        try:
            docs = json.load(urllib.request.urlopen(req, timeout=30)).get('response', {}).get('docs') or [{}]
            return docs[0]
        except urllib.error.HTTPError as ex:
            print('PDOK weigerde even:', postcode, ex.code)
            time.sleep(2 ** poging * 2)
    return {}


found, datums = {}, {}
for reg, url in REGISTERS.items():
    lijst, datums[reg] = rows(url)
    for r in lijst:
        if r['nummer'] in KIES:
            found[r['nummer']] = (reg, r)

missing = sorted(set(KIES) - set(found))
if missing:
    print('niet meer in het register:', ', '.join(missing))

makers = []
for nr, (reg, r) in sorted(found.items(), key=lambda x: KIES[x[0]][0]):
    name, kind = KIES[nr]
    doc = {} if 'region' in HERSTEL.get(nr, {}) else pdok(r['postcode'])
    time.sleep(0.5)
    region = doc.get('provincienaam')
    makers.append({
        'name': name,
        'kind': kind,
        'place': doc.get('woonplaatsnaam') or r['plaats'].title(),
        'region': 'Friesland' if region == 'Fryslân' else region,
        **HERSTEL.get(nr, {}),
        'cokz': nr,
        'bron': REGISTERS[reg],
    })
    if not makers[-1]['region']:
        print('geen provincie gevonden:', nr, name, r['postcode'], r['plaats'])

json.dump({'_uitleg': f"Uit de COKZ-registers van {datums['boerderij']} (boerderij) en {datums['fabriek']} (fabrieken); zie scripts/cokz-makers.py.", 'makers': makers},
          open('scripts/data/cokz-makers.json', 'w'), ensure_ascii=False, indent=1)
print(len(makers), 'kaasmakers uit het COKZ-register')
