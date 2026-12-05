import json, sys, time, urllib.error, urllib.request, urllib.parse, os
PAGES = {
 'en': ['List of cheeses','List of French cheeses','List of British cheeses','List of Dutch cheeses','List of American cheeses',
        'List of Greek Protected Designations of Origin cheeses','List of Swiss cheeses','List of German cheeses','List of English cheeses',
        'List of Spanish cheeses','List of Cornish cheeses','List of Irish cheeses','List of goat cheeses','List of Italian PDO cheeses',
        'List of Italian cheeses','List of Polish cheeses','List of blue cheeses','List of Norwegian cheeses',
        'List of European cheeses with protected geographical status','List of sheep milk cheeses','List of water buffalo cheeses',
        'List of Derbyshire cheeses','List of Israeli cheeses','List of Bosnia and Herzegovina cheeses','List of Levantine cheeses',
        'List of stretch-curd cheeses'],
 'nl': ['Lijst van Franse kazen','Lijst van Belgische kazen','Lijst van Nederlandse kazen','Lijst van Italiaanse kazen','Lijst van Spaanse kazen',
        'Lijst van Zwitserse kazen','Lijst van Britse kazen','Lijst van Griekse kazen','Lijst van Franse kazen met AOP-keurmerk'],
}
os.makedirs('wp', exist_ok=True)
for lang, titles in PAGES.items():
    for t in titles:
        fn = f"wp/{lang}__{t.replace(' ','_')}.html"
        if os.path.exists(fn): continue
        q = urllib.parse.urlencode({'action':'parse','page':t,'prop':'text|revid','format':'json','formatversion':2,'redirects':1})
        req = urllib.request.Request(f'https://{lang}.wikipedia.org/w/api.php?{q}', headers={'User-Agent':'kaaslog-catalog-builder/1.0'})
        for wait in (5, 15, 45, 90):
            try:
                d = json.load(urllib.request.urlopen(req, timeout=60)); break
            except urllib.error.HTTPError as e:
                if e.code != 429: raise
                time.sleep(wait)
        else:
            print('opgegeven', t); continue
        if 'parse' not in d: print('mist', lang, t); continue
        fn = f"wp/{lang}__{t.replace(' ','_')}.html"
        open(fn,'w').write(d['parse']['text'])
        print(lang, t, len(d['parse']['text']))
        time.sleep(3)
