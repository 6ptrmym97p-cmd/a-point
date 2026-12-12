"""Beschermde kazen uit eAmbrosia, het register van de Europese Commissie, in de catalogus.

eAmbrosia (https://webgate.ec.europa.eu/eambrosia-api/) geeft alle beschermde oorsprongsbenamingen (BOB/AOP)
en geografische aanduidingen (BGA/IGP) van de EU, ook die uit het VK, Turkije en Bosnië die in de EU beschermd zijn.
Hergebruik mag met bronvermelding (besluit 2011/833/EU). We nemen alleen de feiten: naam, land, soort bescherming.

    python3 scripts/build-gi-catalog.py --ophalen   # register opnieuw ophalen naar scripts/data/eambrosia-kazen.json
    python3 scripts/build-gi-catalog.py             # src/data/catalog-gi.json opnieuw bouwen

Het resultaat is een laag over de catalogus (zie src/lib/catalogOverlay.ts):
  bijwerken    per bestaande kaas: bob/bga, en waar de naam rommelig was de officiële naam
  nieuw        beschermde kazen die nog niet in de catalogus stonden
  samen        dubbele kazen: oud id -> het id dat blijft (recensies en links blijven werken)
  weg          ids die geen kaas zijn
"""
import json, os, re, sys, unicodedata, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REG = f'{ROOT}/scripts/data/eambrosia-kazen.json'
API = 'https://webgate.ec.europa.eu/eambrosia-api/api/geographical-indications'

LAND = {
    'at': 'Oostenrijk', 'ba': 'Bosnië en Herzegovina', 'be': 'België', 'bg': 'Bulgarije', 'cy': 'Cyprus', 'cz': 'Tsjechië',
    'de': 'Duitsland', 'dk': 'Denemarken', 'es': 'Spanje', 'fi': 'Finland', 'fr': 'Frankrijk', 'gb': 'Verenigd Koninkrijk',
    'gr': 'Griekenland', 'hr': 'Kroatië', 'hu': 'Hongarije', 'ie': 'Ierland', 'it': 'Italië', 'lt': 'Litouwen', 'lv': 'Letland',
    'mt': 'Malta', 'nl': 'Nederland', 'pl': 'Polen', 'pt': 'Portugal', 'ro': 'Roemenië', 'se': 'Zweden', 'si': 'Slovenië',
    'sk': 'Slowakije', 'tr': 'Turkije',
}
VK = {'Engeland', 'Schotland', 'Wales', 'Noord-Ierland', 'Verenigd Koninkrijk'}

# Handmatig nagekeken koppelingen (dossiernummer -> catalogus-ids) waar de namen net verschillen.
KOPPEL = {
    'PDO-FR-0109': ['bleu-de-gex'],
    'PDO-FR-0124': ['mont-d-or-vacherin-du-haut-doubs'],
    'PDO-ES-0045': ['majorero', 'wp-majorero-d-o-p'],
    'PGI-HU-02844': ['wd-q12391503'],
    'PGI-ES-02876': ['garrotxa', 'wp-la-garrotxa'],
    'PDO-CY-01243': ['wp-halloumi-hellim'],
    'PDO-ES-0087': ['manchego'],
    'PGI-ES-02307': ['wd-q123351949'],
    'PDO-PT-0213': ['serra-da-estrela'],
    'PDO-GB-0279': ['west-country-farmhouse-cheddar'],
    'PGI-GB-0889': ['wd-q1266163'],
    'PGI-GB-0285': ['wd-q7707149'],
    'PDO-GB-0282': ['wd-q94011'],
    'PDO-GB-0277': ['blue-stilton'],
    'PDO-GB-0354': ['wd-q1243153'],
    'PGI-GB-0001': ['wp-exmoor-blue'],
    'PDO-GB-0300': ['wd-q3038270'],
    'PGI-GB-0002': ['wd-q1227882'],
    'PDO-GB-0284': ['wd-q135178'],
    'PDO-GB-0280': ['wd-q8245118'],
    'PDO-MT-02973': ['wd-q8079998'],
    'PGI-IT-02807': ['wd-q140642146'],
    'PGI-PL-0835': ['wd-q927281'],
    'PDO-ES-0718': ['wd-q11001474'],
    'PDO-ES-02621': ['wd-q11701587'],
    'PGI-HR-02600': ['wp-skripavac'],
    'PDO-ES-0088': ['tetilla', 'wp-tetilla-d-o-p'],
    'PDO-PT-0267': ['sao-jorge'],
    'PGI-ES-0267': ['wd-q1246813'],
    'PDO-DE-0986': ['wd-q2557248'],
    'PDO-ES-0172': ['wd-q9065235', 'wp-palmero-d-o-p'],
    'PGI-DE-0618': ['wp-hessischer-handkase-hessischer-handkas'],
    'PDO-ES-0605': ['wd-q5460249'],
    'PDO-GR-0448': ['wp-xynomyzithra'],
    'PDO-ES-0085': ['wp-nata-de-cantabria-d-o-p'],
    'PDO-ES-0089': ['zamorano', 'wp-zamorano-d-o-p'],
    'PDO-BE-0312': ['herve'],
    'PGI-SK-0485': ['wd-q1193831'],
    'PGI-FR-03521': ['wp-trefle'],
    # Zelfde naam, maar de Zwitserse Gruyère is niet de Franse IGP.
    'PGI-FR-0612': ['wd-q3118260'],
}
# Geen kaas maar een gerecht van wrongel.
OVERSLAAN = {'PGI-SE-02934'}  # Hälsingeostkaka

# Wat we zeker weten van de nieuwe kazen; naam alleen waar de officiële naam niet past.
NIEUW = {
    'PDO-IT-03355': dict(region='Molise', milkAnimal='koe', style='vers'),
    'PGI-FR-02839': dict(region='Aubrac', milkAnimal='koe', style='vers'),
    'PGI-RO-03544': dict(name='Brânză de burduf de Ibănești', milkAnimal='schaap'),
    'PGI-LV-03539': dict(region='Latgale', milkAnimal='koe', style='vers'),
    'PGI-RO-03380': dict(name='Brânză frământată de Teaca'),
    'PGI-BA-03464': dict(region='Travnik'),
    'PGI-TR-03195': dict(region='Erzurum', milkAnimal='koe'),
    'PDO-SK-03316': dict(region='Liptov', milkAnimal='schaap', style='vers'),
    'PDO-HR+SI-02859': dict(region='Istrië', milkAnimal='schaap', style='hard'),
    'PGI-CY-02872': dict(name='Halitzia Tillirias'),
    'PGI-SE-02629': dict(region='Södermanland', milkAnimal='koe', style='blauw'),
    'PDO-SE-03014': dict(region='Tornedalen', milkAnimal='koe'),
    'PDO-TR-03056': dict(region='Erzincan', milkAnimal='schaap'),
    'PGI-CZ-0399': dict(region='Olomouc', milkAnimal='koe'),
    'PGI-LV-03407': dict(milkAnimal='koe', style='halfhard'),
    'PGI-GB-02090': dict(name='Traditional Welsh Caerphilly', region='Wales', milkAnimal='koe', style='halfhard'),
    'PDO-GB-0283': dict(name="Swaledale Ewes' Cheese", region='Yorkshire', milkAnimal='schaap'),
    'PDO-GB-0277': dict(name='White Stilton', region='Engeland', milkAnimal='koe'),
    'PGI-BA-2881': dict(region='Livno', style='hard'),
    'PGI-GR-02821': dict(name='Kashkavali Pindou', region='Pindos', milkAnimal='schaap', style='halfhard'),
    'PGI-FI-03211': dict(name='Kainuun juustoleipä', region='Kainuu', milkAnimal='koe'),
    'PGI-FI-03212': dict(region='Österbotten', milkAnimal='koe'),
    'PDO-AT-02588': dict(region='Stiermarken', milkAnimal='koe'),
    'PDO-BG-02656': dict(name='Bulgarsko byalo salamureno sirene'),
    'PDO-SE-02413': dict(region='Värmland', milkAnimal='koe', style='hard'),
    'PGI-RO-02361': dict(region='Săveni', milkAnimal='koe', style='halfhard'),
    'PGI-HU-02303': dict(region='Győr-Moson-Sopron', milkAnimal='koe', style='halfhard'),
    'PGI-NL-0329': dict(region='Noord-Holland', milkAnimal='koe', style='halfhard'),
    'PGI-HR-02382': dict(region='Bjelovar', milkAnimal='koe', style='vers'),
    'PGI-SK-1026': dict(region='Zázrivá', milkAnimal='koe'),
    'PDO-GR-0430': dict(name='Formaella Arachovas Parnassou', region='Parnassos', style='hard'),
    'PGI-GR-02387': dict(name='Krasotiri Ko', region='Kos'),
    'PDO-PT-0226': dict(region='Trás-os-Montes', milkAnimal='geit', style='hard'),
    'PGI-SK-1008': dict(region='Klenovec'),
    'PGI-DE-0807': dict(region='Sleeswijk-Holstein', milkAnimal='koe', style='halfhard'),
}

# Dubbel in de catalogus (zelfde kaas, andere naam of bron): oud id -> het id dat blijft.
SAMEN = {
    'wp-roncal-d-o-p': 'roncal',
    'wp-zamorano-d-o-p': 'zamorano',
    'wd-q530307': 'queso-de-la-serena',
    'wp-mahon-menorca-d-o-p': 'mahon-menorca',
    'wp-tetilla-d-o-p': 'tetilla',
    'wp-majorero-d-o-p': 'majorero',
    'wp-murcia-al-vino-d-o-p': 'queso-de-murcia-al-vino',
    'wd-q140642144': 'wd-q63524591',  # Burrata di Andria PGI
    'wp-queijo-serpa': 'wd-q2048709',
    'wp-l-alt-urgell-y-la-cerdanya-d-o-p': 'wp-l-alt-urgell-y-la-cerdanya',
    'wp-quesucos-de-liebana-d-o-p': 'wp-quesucos-de-liebana',
    'wp-fourme-de-cantal': 'cantal',
    'wd-q140642371': 'puzzone-di-moena',  # Spretz Tzaorì is de Ladinische naam
    'wd-q1246822': 'cabrales',  # land stond op Asturië
    'wp-liliputas': 'wd-q11689160',
    'wp-palmero-d-o-p': 'wd-q9065235',
    'wp-la-garrotxa': 'garrotxa',
    'wp-guia-of-flor-de-guia-d-o-p': 'wd-q5460249',
    'wp-flor-de-guia-of-guia-d-o-p': 'wd-q5460249',
    'wd-q761524': 'brocciu',
    'wp-cebreiro-voor-d-o-p-voorgedragen': 'wd-q1217008',
    'wp-san-simon-da-costa-voor-d-o-p-voorgedragen': 'san-simon-da-costa',
    'wd-q140642420': 'wd-q9079780',  # Stelvio o Stilfser
    'wp-stelvio-stilfser': 'wd-q9079780',
    'wp-tiroler-almkase-tiroler-alpkase': 'wd-q9087832',
    'wp-bleu-du-quercy': 'wd-q2906497',
    'wp-casu-axedu-o-frue': 'wd-q140655384',
    'wp-serrat': 'wd-q11922605',
    'wp-lecevacki-sir': 'wd-q134885329',
    'wp-maccagno-o-toma-maccagno': 'wd-q3841973',
    'wp-nanoski': 'wd-q28771803',
    'wp-matusc-o-magro-di-latteria': 'wp-matusc',
    'wp-scuete-fumade-o-ricotta-affumicata': 'wp-scuete-fumade',
    'wp-semitenero-loiano': 'wp-semitenero-di-loiano',
    'wp-toma-of-gressoney': 'wd-q140645917',
    'wp-toma-di-capra-o-crava': 'wp-toma-di-capra',
    'wp-tomino-di-talucco': 'wp-tomino-del-talucco',
    'wd-q1215556': 'wp-l-alt-urgell-y-la-cerdanya',
}
WEG = {'wp-other-pdo-cheeses', 'wd-q5089436', 'wd-q3088359'}  # verzamelingen: 'Cheeses of Mexico', 'Cheese from Finland'
# Cabrales is van koe, schaap en geit samen; het dubbele item zei alleen geit.
NIET_MEE = {('wd-q1246822', 'milkAnimal')}

# Rommelige namen uit de Wikipedia-lijsten die geen register-naam krijgen.
NAAM = {
    'wp-zlatna-kap-tesanj': 'Zlatna kap',
    'wd-q11689160': 'Liliputas',
    'wd-q860761': 'Chimay',
    'wd-q6094564': 'Queso de Vare',
    'wd-q121757100': 'Shirak',
}
LAND_FIX = {'wd-q11689160': 'Litouwen'}

# De hele catalogus met de hand nagelopen: nog meer dubbele, items die geen kaas zijn, kapotte namen, verkeerde landen.
NAGELOPEN = json.load(open(f'{ROOT}/scripts/data/catalogus-nagelopen.json'))
SAMEN.update(NAGELOPEN['samen'])
WEG |= set(NAGELOPEN['weg'])
NAAM.update(NAGELOPEN['naam'])
LAND_FIX.update(NAGELOPEN['land'])
# Ids die eerder door dit script zijn gemaakt en nu in een ander id zijn opgegaan; oude links blijven zo werken.
VROEGER = {'gi-franse-gruyere'}


def eind(i):
    """Het id dat uiteindelijk blijft, ook als het id dat blijft later zelf nog dubbel bleek."""
    while i in SAMEN:
        i = SAMEN[i]
    return i


def norm(s):
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


GENERIC = set('queso queijo queixo formatge fromage de du des la le el di del della dei cheese sir sajt ser syr peyniri kase kas'.split())


def kern(s):
    return ' '.join(t for t in norm(s).split() if t not in GENERIC)


def latijn(s):
    return not re.search(r'[Ͱ-ϿЀ-ӿ]', s)


def schoon(name):
    """Officiële namen netjes: Latijns schrift, zonder 'cheese' achteraan, spaties weg."""
    name = re.sub(r'\s+', ' ', name).strip()
    name = re.sub(r'\s+[Cc]heese$', '', name)
    return name.title() if name.isupper() else name


def rommelig(name):
    return bool(re.search(r'[/;]|D\.O\.P|\b(PGI|PDO|DOP|IGP)\b|voorgedragen', name))


def slug(s):
    return norm(s).replace(' ', '-')[:48]


def ophalen():
    alles, page = [], 0
    while True:
        with urllib.request.urlopen(f'{API}?size=1000&page={page}', timeout=300) as r:
            d = json.load(r)
        alles += d['content']
        if d['last']:
            break
        page += 1
    kaas = []
    for x in alles:
        if not any((c.get('cnText') or '').startswith('0406') for c in x.get('cnClassification') or []):
            continue
        if x.get('removedFlag'):
            continue
        reg = x.get('registration') or {}
        kaas.append({
            'nr': reg.get('fileNumber'), 'id': x['giIdentifier'], 'type': x['giType'], 'namen': x['protectedNames'],
            'landen': x['countries'], 'status': reg.get('status'),
        })
    kaas.sort(key=lambda k: k['nr'])
    json.dump({'bron': API, 'kazen': kaas}, open(REG, 'w'), ensure_ascii=False, indent=1)
    print(f'{len(kaas)} beschermde kazen in {REG}')


def main():
    if '--ophalen' in sys.argv:
        ophalen()
    reg = json.load(open(REG))['kazen']
    cat = []
    for f in ['catalog', 'catalog-makers', 'catalog-wikidata', 'catalog-wikidata-meer', 'catalog-lists']:
        cat += json.load(open(f'{ROOT}/src/data/{f}.json'))
    by_id = {e['id']: e for e in cat}
    # Kazen van één maker (zoals Texelse schapenkaas van drie boerderijen) laten we buiten het koppelen.
    soorten = [e for e in cat if not e.get('makerId')]
    op_naam, op_kern = {}, {}
    for e in soorten:
        op_naam.setdefault(norm(e['name']), []).append(e)
        op_kern.setdefault(kern(e['name']), []).append(e)

    for oud in list(SAMEN):
        SAMEN[oud] = eind(oud)
    for oud, blijft in SAMEN.items():
        assert oud in by_id or oud in VROEGER, oud
        assert oud not in WEG and blijft not in WEG, (oud, blijft)
    for i in [*WEG, *NAAM, *LAND_FIX]:
        assert i in by_id, i

    bijwerken, nieuw, gekoppeld, n_nieuw = {}, [], 0, 0
    for k in reg:
        if k['nr'] in OVERSLAAN:
            continue
        landen = {LAND[c] for c in k['landen']}
        if 'Verenigd Koninkrijk' in landen:
            landen |= VK
        namen = [schoon(n) for n in k['namen']]
        if k['nr'] in KOPPEL:
            treffers = [by_id[i] for i in KOPPEL[k['nr']]]
        else:
            treffers = [e for n in namen for e in op_naam.get(norm(n), [])] or [
                e for n in namen if kern(n) for e in op_kern.get(kern(n), [])
            ]
            treffers = [e for e in treffers if e.get('country') in landen]
        if k['nr'] in NIEUW and k['nr'] not in KOPPEL and treffers:
            raise SystemExit(f"{k['nr']} staat in NIEUW maar lijkt al in de catalogus te staan: {[e['id'] for e in treffers]}")
        beschermd = k['status'] == 'REGISTERED'
        vlag = {'bob': True} if k['type'] == 'PDO' else {'bga': True}
        if treffers:
            gekoppeld += 1
            for e in {e['id']: e for e in treffers}.values():
                eid = SAMEN.get(e['id'], e['id'])
                if eid in WEG:
                    continue
                upd = bijwerken.setdefault(eid, {})
                if beschermd:
                    upd.update(vlag)
                    upd['nr'] = k['nr']
                naam = by_id[eid]['name']
                if rommelig(naam):
                    upd['name'] = next((n for n in namen if latijn(n)), naam)
            if k['nr'] not in NIEUW:
                continue
        info = dict(NIEUW.get(k['nr'], {}))
        naam = info.pop('name', None) or next(n for n in namen if latijn(n))
        e = {'id': 'gi-' + slug(naam), 'name': naam, 'country': LAND[k['landen'][0]], **info}
        if beschermd:
            e.update(vlag)
            e['nr'] = k['nr']
        assert e['id'] not in by_id, e['id']
        nieuw.append(e)
        n_nieuw += 1

    # Overige rommelige namen in de catalogus.
    for e in cat:
        eid = SAMEN.get(e['id'], e['id'])
        if eid != e['id'] or eid in WEG:
            continue
        naam = bijwerken.get(eid, {}).get('name', e['name'])
        if eid in NAAM:
            naam = NAAM[eid]
        elif rommelig(naam):
            delen = [d.strip() for d in re.split(r'\s*[/;]\s*', naam) if d.strip()]
            naam = next((d for d in delen if latijn(d)), delen[0])
            naam = re.sub(r'\s+(D\.O\.P\.?|PGI|PDO|DOP|IGP)$', '', naam).strip()
        if naam != e['name']:
            bijwerken.setdefault(eid, {})['name'] = naam
    for eid, land in LAND_FIX.items():
        bijwerken.setdefault(eid, {})['country'] = land
    # Wat het dubbele item wel wist, gaat mee naar het item dat blijft (een nieuw beschermd item krijgt het meteen).
    nieuw_op_id = {e['id']: e for e in nieuw}
    for oud, blijft in SAMEN.items():
        assert blijft in by_id or blijft in nieuw_op_id, (oud, blijft)
        if oud not in by_id:
            continue
        doel = by_id.get(blijft) or nieuw_op_id[blijft]
        for veld in ['region', 'milkAnimal', 'style', 'raw', 'pdo']:
            if by_id[oud].get(veld) and not doel.get(veld) and (oud, veld) not in NIET_MEE:
                if blijft in nieuw_op_id:
                    doel[veld] = by_id[oud][veld]
                else:
                    bijwerken.setdefault(blijft, {}).setdefault(veld, by_id[oud][veld])

    uit = {
        '_bron': 'eAmbrosia, het register van beschermde benamingen van de Europese Commissie (scripts/build-gi-catalog.py)',
        'bijwerken': dict(sorted(bijwerken.items())),
        'nieuw': sorted(nieuw, key=lambda e: e['id']),
        'samen': dict(sorted(SAMEN.items())),
        'weg': sorted(WEG),
    }
    json.dump(uit, open(f'{ROOT}/src/data/catalog-gi.json', 'w'), ensure_ascii=False, indent=1)
    vlaggen = sum(1 for u in bijwerken.values() if u.get('bob') or u.get('bga'))
    print(f'{len(reg)} kazen in het register: {gekoppeld} al in de catalogus ({vlaggen} kazen kregen BOB/BGA), {n_nieuw} nieuw; '
          f'{sum(1 for u in bijwerken.values() if "name" in u)} namen opgeschoond, {len(SAMEN)} dubbele samengevoegd, {len(WEG)} weg')


if __name__ == '__main__':
    main()
