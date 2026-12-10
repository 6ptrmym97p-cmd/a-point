"""Haalt de EU-lijsten van erkende zuivelbedrijven op uit TRACES (Europese Commissie), naar een lokale cache.

Gebruik: python3 scripts/traces-zuivel.py <cachemap> [LANDCODES...]   (zonder landcodes: de EU)
         python3 scripts/traces-zuivel.py --zoek   (welke landen buiten de EU hebben een lijst)
Elke lidstaat publiceert zijn erkende levensmiddelenbedrijven (verordening (EG) nr. 853/2004); de Commissie verzamelt
ze in TRACES, per land en per sectie. Dit script leest sectie IX (rauwe melk en zuivelproducten, RAW_MILK_EU) via de
openbare zoekpagina, in pagina's van 100, rustig na elkaar. Landen buiten de EU: zie EER en sectie(). Per bedrijf bewaren we alleen wat de makerslijst nodig
heeft: naam, erkenningsnummer, woonplaats, regio's, soort (PP = verwerker, CC = verzamelpunt, ...) en melkdieren.
Het resultaat (<cachemap>/<LAND>.json) gaat niet in de repository; scripts/eu-makers.py kiest daaruit de kaasmakers.
"""
import json, os, sys, time, urllib.error, urllib.parse, urllib.request

BASE = 'https://webgate.ec.europa.eu/tracesnt/directory/listing/establishment/publication'
EU = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split()
# Zwitserland, de EER-landen en Noord-Irland hebben net als de lidstaten een lijst in sectie IX (RAW_MILK_EU). Andere landen
# staan in de lijsten van bedrijven die zuivel naar de EU mogen uitvoeren (RAW_MILK): daar staan vooral exporteurs in.
EER = 'CH NO IS LI XI'.split()
# Alle landcodes (ISO 3166-1), om met --zoek te vinden welke landen een exportlijst hebben.
ISO = '''AD AE AF AG AL AM AO AR AU AZ BA BB BD BF BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CI CL CM CN CO CR CU CV
DJ DM DO DZ EC EG ER ET FJ FK FM FO GA GB GD GE GH GL GM GN GQ GT GW GY HK HN HT ID IL IN IQ IR JM JO JP KE KG KH KI KM
KN KP KR KW KZ LA LB LC LK LR LS LY MA MC MD ME MG MH MK ML MM MN MO MR MU MV MW MX MY MZ NA NE NG NI NP NR NZ OM PA PE
PG PH PK PM PS PW PY QA RS RU RW SA SB SC SD SG SH SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ
UA UG US UY UZ VA VC VE VN VU WS YE ZA ZM ZW'''.split()


def sectie(cc):
    return 'RAW_MILK_EU' if cc in EU or cc in EER else 'RAW_MILK'
UA = {'User-Agent': 'a-point-catalog-builder/1.0 (kaasmakerslijst)', 'Accept': 'application/json'}
PAGE = 100


def get(url):
    for poging in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return json.load(r)
        except urllib.error.HTTPError as ex:
            if ex.code == 404:
                return None
            wait = 10 * 2 ** poging if ex.code in (429, 503) else 5 * (poging + 1)
            print(f'  {ex.code}, opnieuw over {wait}s', flush=True)
            time.sleep(wait)
        except (urllib.error.URLError, TimeoutError, ConnectionError) as ex:
            print(f'  {ex}, opnieuw', flush=True)
            time.sleep(5 * (poging + 1))
    raise SystemExit(f'{url} lukt niet')


def reduce(x):
    city = x.get('cityReference') or (x.get('address') or {}).get('cityReference') or {}
    return {
        'naam': (x.get('operatorName') or '').strip(),
        'nr': x.get('approvalNumber'),
        'plaats': city.get('name'),
        'postcode': city.get('postalCode'),
        'regio': [r.get('name') for r in city.get('hierarchicalRegions') or []],
        'regiocode': [r.get('code') for r in city.get('hierarchicalRegions') or []],
        'soort': [a.get('officialCode') for a in x.get('operatorActivityTypes') or []],
        'dieren': sorted({s.get('code') for rem in x.get('remarks') or [] for s in (rem if isinstance(rem, list) else [rem]) if isinstance(s, dict) and s.get('code')}),
        'vertrouwelijk': bool(x.get('confidential')),
    }


def harvest(cc, out):
    path = os.path.join(out, f'{cc}.json')
    if os.path.exists(path):
        print(cc, 'staat al in de cache')
        return
    rows, offset = [], 0
    while True:
        q = urllib.parse.urlencode({'sort': 'name.value', 'max': PAGE, 'offset': offset})
        page = get(f'{BASE}/establishments/{cc}/{sectie(cc)}?{q}')
        if not page:
            break
        rows += [reduce(x) for x in page]
        offset += len(page)
        print(f'{cc}: {offset}', flush=True)
        if len(page) < PAGE:
            break
        time.sleep(1.5)
    json.dump(rows, open(path, 'w'), ensure_ascii=False)
    print(cc, len(rows), 'bedrijven', flush=True)
    time.sleep(3)


def zoek():
    """Welke landen buiten de EU hebben een lijst? Eén verzoek per land, rustig na elkaar."""
    gevonden = []
    for cc in EER + ISO:
        page = get(f'{BASE}/establishments/{cc}/{sectie(cc)}?max=1')
        if page:
            gevonden.append(cc)
            print('lijst:', cc, flush=True)
        time.sleep(1)
    print(' '.join(gevonden))


if __name__ == '__main__':
    out = sys.argv[1]
    if out == '--zoek':
        zoek()
        raise SystemExit
    os.makedirs(out, exist_ok=True)
    for cc in sys.argv[2:] or EU:
        harvest(cc, out)
