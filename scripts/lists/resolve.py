"""Koppelt Wikipedia-titels aan Wikidata-items en haalt land, foto, soort en artikelen op."""
import json, time, urllib.error, urllib.parse, urllib.request

UA = {'User-Agent': 'kaaslog-catalog-builder/1.0'}


def get(url, params):
    params = {**params, 'format': 'json', 'formatversion': 2}
    req = urllib.request.Request(url + '?' + urllib.parse.urlencode(params), headers=UA)
    for wait in (5, 15, 45, 90):
        try:
            return json.load(urllib.request.urlopen(req, timeout=90))
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503): raise
            time.sleep(wait)
    raise RuntimeError('opgegeven')


c = json.load(open('candidates.json'))
titles = {}
for e in c:
    if 'wp' in e:
        titles.setdefault(e['wp'][0], set()).add(e['wp'][1])

title_q = {}
for lang, ts in titles.items():
    ts = sorted(ts)
    for i in range(0, len(ts), 50):
        batch = ts[i:i + 50]
        d = get(f'https://{lang}.wikipedia.org/w/api.php', {'action': 'query', 'prop': 'pageprops', 'ppprop': 'wikibase_item', 'redirects': 1, 'titles': '|'.join(batch)})
        q = d['query']
        back = {}
        for n in q.get('normalized', []): back[n['to']] = n['from']
        for r in q.get('redirects', []): back[r['to']] = back.get(r['from'], r['from'])
        for p in q.get('pages', []):
            qid = p.get('pageprops', {}).get('wikibase_item')
            if not qid: continue
            orig = back.get(p['title'], p['title'])
            title_q[f'{lang}:{orig}'] = qid
            title_q[f'{lang}:{p["title"]}'] = qid
        time.sleep(1)
print(len(title_q), 'titels gekoppeld')

qids = sorted(set(title_q.values()))
items = {}
for i in range(0, len(qids), 50):
    d = get('https://www.wikidata.org/w/api.php', {'action': 'wbgetentities', 'ids': '|'.join(qids[i:i + 50]), 'props': 'claims|labels|sitelinks', 'languages': 'nl|en', 'sitefilter': 'nlwiki|enwiki'})
    for q, ent in d.get('entities', {}).items():
        cl = ent.get('claims', {})
        vals = lambda p: [s['mainsnak'].get('datavalue', {}).get('value') for s in cl.get(p, []) if s['mainsnak'].get('datavalue')]
        items[q] = {
            'p31': [v['id'] for v in vals('P31') if isinstance(v, dict)],
            'p279': [v['id'] for v in vals('P279') if isinstance(v, dict)],
            'country': [v['id'] for v in vals('P495') if isinstance(v, dict)] or [v['id'] for v in vals('P17') if isinstance(v, dict)],
            'img': next((v for v in vals('P18') if isinstance(v, str)), None),
            'nl': ent.get('labels', {}).get('nl', {}).get('value'),
            'en': ent.get('labels', {}).get('en', {}).get('value'),
            'nlwiki': ent.get('sitelinks', {}).get('nlwiki', {}).get('title'),
            'enwiki': ent.get('sitelinks', {}).get('enwiki', {}).get('title'),
        }
    time.sleep(1)

# Namen van landen
cq = sorted({x for it in items.values() for x in it['country']})
clabel = {}
for i in range(0, len(cq), 50):
    d = get('https://www.wikidata.org/w/api.php', {'action': 'wbgetentities', 'ids': '|'.join(cq[i:i + 50]), 'props': 'labels', 'languages': 'nl'})
    for q, ent in d.get('entities', {}).items():
        clabel[q] = ent.get('labels', {}).get('nl', {}).get('value')
    time.sleep(1)

json.dump({'title_q': title_q, 'items': items, 'countries': clabel}, open('resolved.json', 'w'), ensure_ascii=False)
print(len(items), 'items;', sum(1 for i in items.values() if i['img']), 'met foto')
