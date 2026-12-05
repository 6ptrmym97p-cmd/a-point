"""Haalt kazen uit de Wikipedia-lijsten: alleen feiten (naam, land, streek, melk, stijl, maker, keurmerk, artikel)."""
import glob, json, re, unicodedata
from wpparse import parse, grid

COUNTRY = {
    'Algeria': 'Algerije', 'Benin': 'Benin', 'Egypt': 'Egypte', 'Ethiopia': 'Ethiopië', 'Mauritania': 'Mauritanië', 'Nigeria': 'Nigeria',
    'South Africa': 'Zuid-Afrika', 'Armenia': 'Armenië', 'China': 'China', 'Georgia': 'Georgië', 'India': 'India', 'Indonesia': 'Indonesië',
    'Japan': 'Japan', 'Korea': 'Korea', 'Malaysia': 'Maleisië', 'Mongolia': 'Mongolië', 'Nepal': 'Nepal', 'Philippines': 'Filipijnen',
    'Albania': 'Albanië', 'Austria': 'Oostenrijk', 'Belgium': 'België', 'Bosnia and Herzegovina': 'Bosnië en Herzegovina', 'Bulgaria': 'Bulgarije',
    'Croatia': 'Kroatië', 'Cyprus': 'Cyprus', 'Czech Republic': 'Tsjechië', 'Denmark': 'Denemarken', 'Estonia': 'Estland', 'Finland': 'Finland',
    'Greece': 'Griekenland', 'Hungary': 'Hongarije', 'Iceland': 'IJsland', 'Kosovo': 'Kosovo', 'Latvia': 'Letland', 'Luxembourg': 'Luxemburg',
    'Malta': 'Malta', 'Moldova': 'Moldavië', 'Montenegro': 'Montenegro', 'North Macedonia': 'Noord-Macedonië', 'Norway': 'Noorwegen',
    'Poland': 'Polen', 'Portugal': 'Portugal', 'Romania': 'Roemenië', 'Russia': 'Rusland', 'Serbia': 'Servië', 'Slovakia': 'Slowakije',
    'Slovenia': 'Slovenië', 'Sweden': 'Zweden', 'Ukraine': 'Oekraïne', 'United Kingdom': 'Verenigd Koninkrijk', 'Iran': 'Iran', 'Israel': 'Israël',
    'Turkey': 'Turkije', 'Yemen': 'Jemen', 'Canada': 'Canada', 'Costa Rica': 'Costa Rica', 'El Salvador': 'El Salvador', 'Honduras': 'Honduras',
    'Mexico': 'Mexico', 'Nicaragua': 'Nicaragua', 'United States': 'Verenigde Staten', 'Australia': 'Australië', 'Argentina': 'Argentinië',
    'Bolivia': 'Bolivia', 'Brazil': 'Brazilië', 'Chile': 'Chili', 'Colombia': 'Colombia', 'Paraguay': 'Paraguay', 'Peru': 'Peru',
    'Uruguay': 'Uruguay', 'Venezuela': 'Venezuela', 'France': 'Frankrijk', 'Italy': 'Italië', 'Spain': 'Spanje', 'Netherlands': 'Nederland',
    'Germany': 'Duitsland', 'Switzerland': 'Zwitserland', 'Ireland': 'Ierland', 'Lebanon': 'Libanon', 'Syria': 'Syrië', 'Jordan': 'Jordanië',
    'Palestine': 'Palestina', 'Lithuania': 'Litouwen', 'Belarus': 'Wit-Rusland', 'New Zealand': 'Nieuw-Zeeland', 'Afghanistan': 'Afghanistan',
    'Azerbaijan': 'Azerbeidzjan', 'Kazakhstan': 'Kazachstan', 'Kyrgyzstan': 'Kirgizië', 'Tajikistan': 'Tadzjikistan', 'Pakistan': 'Pakistan',
    'Bangladesh': 'Bangladesh', 'Sri Lanka': 'Sri Lanka', 'Vietnam': 'Vietnam', 'Thailand': 'Thailand', 'Iraq': 'Irak', 'Saudi Arabia': 'Saoedi-Arabië',
    'Tunisia': 'Tunesië', 'Morocco': 'Marokko', 'Libya': 'Libië', 'Sudan': 'Soedan', 'Kenya': 'Kenia', 'Cuba': 'Cuba', 'Ecuador': 'Ecuador',
    'Dominican Republic': 'Dominicaanse Republiek', 'Puerto Rico': 'Puerto Rico', 'Guatemala': 'Guatemala', 'Panama': 'Panama',
    'Czechia': 'Tsjechië', 'Bhutan': 'Bhutan', 'Tibet': 'Tibet', 'Andorra': 'Andorra',
}
# Per lijst: land, eventueel streek, melk of stijl die voor de hele lijst gelden.
LISTS = {
    'en__List_of_French_cheeses': {'country': 'Frankrijk'}, 'en__List_of_British_cheeses': {'country': 'Verenigd Koninkrijk'},
    'en__List_of_Dutch_cheeses': {'country': 'Nederland'}, 'en__List_of_American_cheeses': {'country': 'Verenigde Staten'},
    'en__List_of_Greek_Protected_Designations_of_Origin_cheeses': {'country': 'Griekenland', 'pdo': True},
    'en__List_of_Swiss_cheeses': {'country': 'Zwitserland'}, 'en__List_of_German_cheeses': {'country': 'Duitsland'},
    'en__List_of_English_cheeses': {'country': 'Verenigd Koninkrijk', 'region': 'Engeland'}, 'en__List_of_Spanish_cheeses': {'country': 'Spanje'},
    'en__List_of_Cornish_cheeses': {'country': 'Verenigd Koninkrijk', 'region': 'Cornwall'}, 'en__List_of_Irish_cheeses': {'country': 'Ierland'},
    'en__List_of_goat_cheeses': {'milk': 'geit'}, 'en__List_of_Italian_PDO_cheeses': {'country': 'Italië', 'pdo': True},
    'en__List_of_Italian_cheeses': {'country': 'Italië'}, 'en__List_of_Polish_cheeses': {'country': 'Polen'},
    'en__List_of_blue_cheeses': {'style': 'blauw'}, 'en__List_of_Norwegian_cheeses': {'country': 'Noorwegen'},
    'en__List_of_European_cheeses_with_protected_geographical_status': {}, 'en__List_of_sheep_milk_cheeses': {'milk': 'schaap'},
    'en__List_of_water_buffalo_cheeses': {'milk': 'buffel'}, 'en__List_of_Derbyshire_cheeses': {'country': 'Verenigd Koninkrijk', 'region': 'Derbyshire'},
    'en__List_of_Israeli_cheeses': {'country': 'Israël'}, 'en__List_of_Bosnia_and_Herzegovina_cheeses': {'country': 'Bosnië en Herzegovina'},
    'en__List_of_Levantine_cheeses': {}, 'en__List_of_stretch-curd_cheeses': {}, 'en__List_of_cheeses': {},
    'nl__Lijst_van_Franse_kazen': {'country': 'Frankrijk'}, 'nl__Lijst_van_Belgische_kazen': {'country': 'België'},
    'nl__Lijst_van_Nederlandse_kazen': {'country': 'Nederland'}, 'nl__Lijst_van_Italiaanse_kazen': {'country': 'Italië'},
    'nl__Lijst_van_Spaanse_kazen': {'country': 'Spanje'}, 'nl__Lijst_van_Zwitserse_kazen': {'country': 'Zwitserland'},
    'nl__Lijst_van_Britse_kazen': {'country': 'Verenigd Koninkrijk'}, 'nl__Lijst_van_Griekse_kazen': {'country': 'Griekenland'},
    'nl__Lijst_van_Franse_kazen_met_AOP-keurmerk': {'country': 'Frankrijk', 'pdo': True},
}
REGION = {
    'Lombardy': 'Lombardije', 'Piedmont': 'Piëmont', 'Tuscany': 'Toscane', 'Sicily': 'Sicilië', 'Sardinia': 'Sardinië', 'Apulia': 'Apulië',
    'Campania': 'Campanië', 'Calabria': 'Calabrië', 'Aosta Valley': "Valle d'Aosta", 'Trentino': 'Trentino', 'Veneto': 'Veneto',
    'Friuli-Venezia Giulia': 'Friuli-Venezia Giulia', 'Friuli Venezia Giulia': 'Friuli-Venezia Giulia', 'Emilia-Romagna': 'Emilia-Romagna',
    'Liguria': 'Ligurië', 'Umbria': 'Umbrië', 'Marche': 'Marche', 'Abruzzo': 'Abruzzo', 'Molise': 'Molise', 'Basilicata': 'Basilicata',
    'Lazio': 'Lazio', 'South Tyrol': 'Zuid-Tirol', 'Trentino-Alto Adige': 'Trentino-Zuid-Tirol', 'Trentino-South Tyrol': 'Trentino-Zuid-Tirol',
    'Catalonia': 'Catalonië', 'Aragon': 'Aragón', 'Castile and León': 'Castilië en León', 'Valencian Community': 'Valencia',
    'Andalusia': 'Andalusië', 'Asturias': 'Asturië', 'Basque Country': 'Baskenland', 'Galicia': 'Galicië', 'Cantabria': 'Cantabrië',
    'Navarre': 'Navarra', 'Canary Islands': 'Canarische Eilanden', 'Balearic Islands': 'Balearen', 'Extremadura': 'Extremadura',
    'Castilla–La Mancha': 'Castilië-La Mancha', 'Castilla-La Mancha': 'Castilië-La Mancha', 'Castile-La Mancha': 'Castilië-La Mancha',
    'Region of Murcia': 'Murcia', 'Murcia': 'Murcia', 'La Rioja': 'La Rioja', 'Community of Madrid': 'Madrid', 'Madrid': 'Madrid',
    'Wales': 'Wales', 'Scotland': 'Schotland', 'England': 'Engeland', 'Northern Ireland': 'Noord-Ierland',
}
SKIP_SECTIONS = re.compile(r'contents|see also|references|bibliography|external links|notes|further reading|sources|literatuur|zie ook|externe links|bronnen|referenties|citations|footnotes|inhoud|gallery|history|commercial brands|production', re.I)
GENERIC = {'cheese', 'formaggio', 'queso', 'fromage', 'kaas', 'caprino', 'pecorino', 'ricotta', 'mozzarella', 'formaggio di capra', 'goat cheese',
           'blue cheese', 'cream cheese', 'curd', 'paneer', 'feta', 'halloumi', 'tomme', 'brie', 'camembert', 'cheddar', 'gouda', 'edam',
           'goudse', 'goudse kaas', 'quark', 'kwark', 'cottage cheese', 'string cheese', 'smoked cheese', 'rookkaas', 'processed cheese'}


def norm(s):
    s = unicodedata.normalize('NFD', s or '')
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = re.sub(r'\s*\((cheese|kaas|fromage|formaggio|queso)\)$', '', s.lower())
    s = re.sub(r'\s+(cheese|pdo|dop|aop|aoc|pat|igp|pgi)$', '', s)
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def clean_name(s):
    s = re.sub(r'\s+', ' ', s).strip(' .;:*•')
    s = re.sub(r'\[[^\]]*\]', '', s)
    s = re.split(r' – | — | - |: | \(|, | or | of ook ', s, maxsplit=1)[0]
    s = re.sub(r'\s*\((cheese|kaas|fromage|formaggio|queso)\)$', '', s, flags=re.I)
    s = re.sub(r'\s+(cheese|kaas)$', '', s, flags=re.I) if not re.search(r'\b(goat|blue|cream|white)\s+cheese$', s, re.I) else s
    s = re.sub(r'\s+(AOP|AOC|DOP|PDO|PGI|IGP|PAT|®|™)$', '', s).strip(' ®™')
    return s.strip()


def good_name(n):
    if re.match(r'^(references|external links|notes|bibliography|see also|further reading|sources|bronnen|literatuur)$', n, re.I): return False
    return 3 <= len(n) <= 50 and len(n.split()) <= 7 and re.search(r'[a-zà-ÿ]', n) and norm(n) not in GENERIC and not re.match(r'^(list|lijst|the |a |an |see |zie )', n, re.I)


def milk_of(text):
    t = text.lower()
    found = set()
    if re.search(r"\bcow|\bkoe|\bbovine", t): found.add('koe')
    if re.search(r"\bgoat|\bgeit|\bcapr", t): found.add('geit')
    if re.search(r"\bsheep|\bewe|\bschaap|\bovine", t): found.add('schaap')
    if re.search(r"\bbuffalo|\bbuffel|\bbufal", t): found.add('buffel')
    if 'mixed' in t or 'gemengd' in t or len(found) > 1: return 'gemengd' if found or 'mixed' in t else None
    return found.pop() if found else None


def style_of(text):
    t = text.lower()
    if re.search(r'\bblue|\bblauw|\bbleu\b|veined', t): return 'blauw'
    if re.search(r'washed[- ]rind|smear[- ]ripened|gewassen korst|roodflora', t): return 'gewassen-korst'
    if re.search(r'bloomy|white[- ]mou?ld|soft[- ]ripened|witte korst|witschimmel|camembert[- ]style|brie[- ]style', t): return 'witte-korst'
    if re.search(r'\bfresh\b|\bverse?\b|cream cheese|\bricotta|whey cheese|cottage', t): return 'vers'
    if re.search(r'semi[- ]?hard|semi[- ]?soft|semi[- ]?firm|halfhard|halfzacht|medium[- ]hard', t): return 'halfhard'
    if re.search(r'\bhard\b|extra[- ]hard|\bgrana\b|pressed cooked', t): return 'hard'
    return None


MAKERISH = re.compile(r"creamery|dairy|dairies|farm|cheese ?(company|co\b|makers?)|fromagerie|laiterie|caseificio|k[äa]serei|kaas|zuivel|ltd|& sons?|abbey|monastery|cooperative|co-op", re.I)


def maker_of(text):
    m = re.search(r'\b(?:produced|made|manufactured|created) (?:by|at) (?:the )?([A-Z][\w&\'’.-]*(?: [A-Z&][\w&\'’.-]*| (?:and|&|of|de|du|la|van) [A-Z][\w\'’.-]*){0,5})', text)
    if not m: return None
    v = m.group(1).strip(' .')
    # Alleen iets dat op een bedrijf lijkt; anders is het vaak een plaats of een half zinsdeel.
    return v if 3 <= len(v) <= 50 and MAKERISH.search(v) else None


def pick_link(name, links):
    n = norm(name)
    for l in links:
        if l.get('red') or not l['title']: continue
        lt, tt = norm(l['text']), norm(l['title'])
        if lt and (lt == n or n.startswith(lt) or lt.startswith(n) or tt == n or tt.startswith(n)):
            return l['title']
    return None


out = []
for fn in sorted(glob.glob('wp/*.html')):
    key = fn[3:-5]
    lang = key[:2]
    title = key[4:].replace('_', ' ')
    base = LISTS.get(key, {})
    p = parse(open(fn).read())

    def add(name, links, rest, section, extra=None):
        name = clean_name(name)
        if not good_name(name): return
        if SKIP_SECTIONS.search(section or ''): return
        e = {'name': name, 'src': [lang, title]}
        wp = pick_link(name, links)
        if wp: e['wp'] = [lang, wp]
        country = base.get('country') or COUNTRY.get((section or '').strip())
        if country: e['country'] = country
        region = base.get('region') or REGION.get((section or '').strip())
        if not region:
            for part in re.split(r' – | - |, |\(|\)', rest):
                if part.strip() in REGION: region = REGION[part.strip()]; break
        if region: e['region'] = region
        milk = base.get('milk') or milk_of(rest)
        if milk: e['milkAnimal'] = milk
        style = base.get('style') or style_of(section or '') or style_of(rest)
        if style: e['style'] = style
        if base.get('pdo') or re.search(r'\b(PDO|DOP|AOP|AOC|BOB|DOC|D\.O\.P\.)\b', rest): e['pdo'] = True
        mk = maker_of(rest)
        if mk: e['maker'] = mk
        if extra:
            e.update({k: v for k, v in extra.items() if v})
        if 'maker' in e and re.search(r'closed|gesloten|ceased', e['maker'], re.I): return
        if 'maker' in e: e['maker'] = re.sub(r'\s*\([^)]*\)', '', e['maker']).strip()
        out.append(e)

    # Opsommingen (buiten tabellen)
    for li in p.lists:
        text = re.sub(r'\s+', ' ', li['text']).strip()
        if not text or not li['links'] and len(text) > 80: continue
        name = text
        rest = text[len(clean_name(text)):]
        add(name, li['links'], rest, li['section'])

    # Tabellen
    for t in p.tables:
        g = grid(t)
        if len(g) < 2: continue
        head = [re.sub(r'\s+', ' ', c.text).strip().lower() for c in g[0]]
        def col(*names):
            for i, h in enumerate(head):
                if any(h == n or h.startswith(n) for n in names): return i
            return None
        ni = col('name and styles', 'cheese name', 'name', 'cheese', 'kaas', 'designation')
        if ni is None: continue
        ri, mi, ti, pi = col('producing region', 'region', 'county', 'production zone', 'regio'), col('milk', 'type of milk'), col('type'), col('producer')
        di = col('designation', 'dop/pdo', 'aop sinds', 'year designated appellation', 'aocp')
        for row in g[1:]:
            if len(row) <= ni or row[ni].header and len(row) == 1: continue
            cell = row[ni]
            txt = lambda i: re.sub(r'\s+', ' ', row[i].text).strip() if i is not None and i < len(row) else ''
            tval = txt(ti)
            extra = {}
            if ri is not None: extra['region'] = REGION.get(txt(ri), txt(ri)) if len(txt(ri)) <= 40 else None
            if mi is not None and milk_of(txt(mi)): extra['milkAnimal'] = milk_of(txt(mi))
            if tval in ('PDO', 'PGI', 'TSG', 'DOP', 'IGP'): extra['pdo'] = tval in ('PDO', 'DOP')
            elif style_of(tval): extra['style'] = style_of(tval)
            if pi is not None and 3 <= len(txt(pi)) <= 60: extra['maker'] = txt(pi)
            if di is not None and ni != di and txt(di) and key != 'en__List_of_European_cheeses_with_protected_geographical_status': extra['pdo'] = True
            add(cell.text, cell.links, '', t['section'], extra)

json.dump(out, open('candidates.json', 'w'), ensure_ascii=False, indent=0)
print(len(out), 'regels')
