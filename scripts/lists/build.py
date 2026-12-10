"""Voegt de kazen uit de Wikipedia-lijsten samen tot src/data/catalog-lists.json.

Volgorde (vanuit een lege werkmap, met deze map in PYTHONPATH):
  python3 fetch_lists.py   # lijsten ophalen naar wp/
  python3 extract.py       # feiten eruit halen -> candidates.json
  python3 resolve.py       # Wikidata-items, land, foto -> resolved.json
  python3 build.py <projectmap>

Alleen feiten (naam, land, streek, melk, stijl, maker, keurmerk); geen beschrijvingen uit Wikipedia.
Kazen die al in de catalogus staan (zelfde Wikidata-item of zelfde naam in hetzelfde land) slaan we over.
Schrijft ook scripts/data/catalog-lists-extra.json: per kaas het artikel, de bronlijst en een eventuele foto,
voor build-catalog-details.py en build-catalog-images.py.
"""
import json, os, re, sys, unicodedata

root = sys.argv[1]
cands = json.load(open('candidates.json'))
res = json.load(open('resolved.json'))
title_q, items, clabel = res['title_q'], res['items'], res['countries']
curated = json.load(open(f'{root}/src/data/catalog.json'))
wikidata = json.load(open(f'{root}/src/data/catalog-wikidata.json')) + json.load(open(f'{root}/src/data/catalog-wikidata-meer.json'))
details = json.load(open(f'{root}/src/data/catalog-details.json'))


def norm(s):
    s = unicodedata.normalize('NFD', s or '')
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = re.sub(r'\s*\((cheese|kaas|fromage|formaggio|queso)\)$', '', s.lower())
    s = re.sub(r'\s+(cheese|pdo|dop|aop|aoc|pat|igp|pgi)$', '', s)
    s = re.sub(r'^(queso|formaggio|fromage|tomme|kaas) (de |del |di |du )?', '', s)
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def slug(s):
    return norm(s).replace(' ', '-')[:48]


# Wat geen kaas is: personen, plaatsen, streken, bedrijven, gerechten.
NOT_CHEESE = {'Q5', 'Q515', 'Q486972', 'Q3957', 'Q532', 'Q747074', 'Q484170', 'Q6256', 'Q82794', 'Q4830453', 'Q783794', 'Q891723',
              'Q1549591', 'Q2039348', 'Q123705', 'Q15284', 'Q1637706', 'Q2074737', 'Q107390', 'Q35657', 'Q34442', 'Q746549', 'Q4022'}
GEO_ALIASES = {'Verenigd Koninkrijk': {'Engeland', 'Schotland', 'Wales', 'Noord-Ierland', 'Verenigd Koninkrijk'}}

have_q = {e['id'][3:].upper() for e in wikidata} | {d['q'] for d in details.values() if 'q' in d}
have_name = {}
for e in curated + wikidata:
    have_name.setdefault(norm(e['name']), set()).add(e.get('country'))


def known(name, country):
    cs = have_name.get(norm(name))
    if not cs: return False
    if not country or None in cs: return True
    return bool(cs & GEO_ALIASES.get(country, {country}))


merged = {}
for c in cands:
    q = title_q.get(f"{c['wp'][0]}:{c['wp'][1]}") if 'wp' in c else None
    it = items.get(q) if q else None
    if it and set(it['p31']) & NOT_CHEESE:
        q, it = None, None
        c.pop('wp', None)
    if q and q in have_q:
        continue
    name = c['name']
    country = c.get('country')
    if not country and it and it['country']:
        country = clabel.get(it['country'][0])
    if country in ('Engeland', 'Schotland', 'Wales', 'Noord-Ierland'):
        c.setdefault('region', country)
        country = 'Verenigd Koninkrijk'
    if not country or known(name, country):
        continue
    key = q or f'{norm(name)}|{country}'
    e = merged.setdefault(key, {'name': name, 'country': country, '_q': q, '_src': c['src'], '_wp': None, '_img': None})
    if c.get('region'):
        r = re.sub(r'^(County|Co\.) ', '', c['region']).strip()
        c['region'] = r if len(r) <= 32 and not re.search(r'PDO|PGI|DOP|–|\d|,| and | e ', r) else None
    for k in ('region', 'milkAnimal', 'style', 'maker'):
        if c.get(k) and not e.get(k): e[k] = c[k]
    if c.get('pdo'): e['pdo'] = True
    if it:
        e['_wp'] = ['nl', it['nlwiki']] if it.get('nlwiki') else (['en', it['enwiki']] if it.get('enwiki') else None)
        e['_img'] = it.get('img')
    elif c.get('wp') and not e['_wp']:
        e['_wp'] = c['wp']

# Zelfde naam en land via twee wegen (met en zonder Wikidata-item): houd die met item.
by_nc = {}
for key, e in list(merged.items()):
    k2 = f"{norm(e['name'])}|{e['country']}"
    if k2 in by_nc:
        other = by_nc[k2]
        keep, drop = (e, other) if e['_q'] and not other['_q'] else (other, e)
        for k, v in drop.items():
            if v and not keep.get(k): keep[k] = v
        merged = {kk: vv for kk, vv in merged.items() if vv is not drop}
        by_nc[k2] = keep
    else:
        by_nc[k2] = e

out, extra, used = [], {}, set()
for e in sorted(merged.values(), key=lambda e: norm(e['name'])):
    cid = 'wd-' + e['_q'].lower() if e['_q'] else 'wp-' + slug(e['name'])
    if cid in used:
        cid = f"{cid}-{slug(e['country'])}"
    if cid in used:
        continue
    used.add(cid)
    entry = {'id': cid, 'name': e['name'][0].upper() + e['name'][1:], 'country': e['country']}
    for k in ('region', 'milkAnimal', 'style', 'pdo'):
        if e.get(k): entry[k] = e[k]
    if entry['country'] == 'Nederland' and re.search(r'gouda|boerenkaas', norm(entry['name'])):
        entry['isGouda'] = True
    out.append(entry)
    x = {'src': e['_src']}
    if e.get('maker'): x['maker'] = e['maker']
    if e['_q']: x['q'] = e['_q']
    if e['_wp']: x['wp'] = e['_wp']
    if e['_img']: x['img'] = e['_img']
    extra[cid] = x

with open(f'{root}/src/data/catalog-lists.json', 'w') as f:
    f.write('[\n' + ',\n'.join('  ' + json.dumps(e, ensure_ascii=False, separators=(',', ':')) for e in out) + '\n]\n')
os.makedirs(f'{root}/scripts/data', exist_ok=True)
json.dump(extra, open(f'{root}/scripts/data/catalog-lists-extra.json', 'w'), ensure_ascii=False, indent=0, sort_keys=True)

from collections import Counter
print(len(out), 'nieuwe kazen;', sum('q' in x for x in extra.values()), 'met Wikidata-item;', sum('wp' in x for x in extra.values()), 'met artikel;',
      sum('img' in x for x in extra.values()), 'met foto;', sum('maker' in x for x in extra.values()), 'met maker')
print(Counter(e['country'] for e in out).most_common(25))
