"""Vult provincie en woonplaats aan bij de kaasmakers uit OpenStreetMap, via de PDOK Locatieserver (open overheidsdata).

Gebruik: python3 scripts/osm-provincies.py <osm.json> <uit.json>
Nodig als de Overpass-vraag per provincie (scripts/osm-kaasmakers.overpass) niet lukt: dan zet dit script
'addr:province' (en zo nodig 'addr:city') bij elk punt, en leest build-makers.py die.
"""
import json, sys, time, urllib.parse, urllib.request

data = json.load(open(sys.argv[1]))
found = 0
for e in data['elements']:
    lat = e.get('lat') or e.get('center', {}).get('lat')
    lon = e.get('lon') or e.get('center', {}).get('lon')
    if lat is None:
        continue
    q = urllib.parse.urlencode({'lat': lat, 'lon': lon, 'rows': 1, 'type': 'adres', 'fl': 'provincienaam,woonplaatsnaam'})
    req = urllib.request.Request('https://api.pdok.nl/bzk/locatieserver/search/v3_1/reverse?' + q,
                                 headers={'User-Agent': 'kaaslog-catalog-builder/1.0'})
    try:
        doc = (json.load(urllib.request.urlopen(req, timeout=30)).get('response', {}).get('docs') or [{}])[0]
    except Exception as ex:
        print('overgeslagen:', e.get('tags', {}).get('name'), ex)
        continue
    t = e.setdefault('tags', {})
    if doc.get('provincienaam'):
        t['addr:province'] = doc['provincienaam']
        found += 1
    if doc.get('woonplaatsnaam') and not (t.get('addr:city') or t.get('addr:place')):
        t['addr:city'] = doc['woonplaatsnaam']
    time.sleep(0.2)
json.dump(data, open(sys.argv[2], 'w'), ensure_ascii=False)
print(found, 'van', len(data['elements']), 'met provincie')
