"""Maakt de naam van een fotomaker van Wikimedia Commons leesbaar voor de naamsvermelding in de app.

Commons geeft in het veld Artist vaak wiki-opmaak terug: handtekeningen met tijdstip ("--Naam 15:27, 26 August 2007 (UTC)"),
"User:Naam", "(talk)", links tussen [ ] en standaardzinnen als "No machine-readable author provided. Naam assumed".
Hier blijft alleen de naam over. De build-scripts voor catalogusfoto's gebruiken dit; los draaien schoont
src/data/catalog-images.json op zijn plek op:

    python3 scripts/fotomakers.py
"""
import json, re, sys
from pathlib import Path

MAX = 80


def naam_maker(raw: str) -> str:
    s = (raw or '').strip()
    m = re.match(r'No machine-readable author provided\.\s*(.+?)\s+assumed', s)
    if m:
        s = m.group(1)
    m = re.match(r'The original uploader was (.+?) at ', s)
    if m:
        s = m.group(1)
    m = re.search(r'\bfeito por (.+?)(?:\s+Re\b.*)?$', s)
    if m:
        s = m.group(1)
    s = re.sub(r'\[https?://\S+\s+([^\]]+)\]', r'\1', s)  # [url Naam]
    s = re.sub(r'\(?\b(?:https?://|www\.)\S+\)?', '', s)  # losse webadressen
    s = re.sub(r'\S+@\S+', '', s)  # e-mailadressen
    s = re.sub(r"\bI(?:'d| would) appreciate.*$", '', s)
    s = re.sub(r'\d{1,2}:\d{2}, \d{1,2} \w+ \d{4} \(UTC\)', '', s)  # tijdstip van een handtekening
    s = re.sub(r'\bUser[_ ]talk:\S+', '', s)
    s = re.sub(r'\((?:talk|overleg|discussion)\)', '', s, flags=re.I)
    s = re.sub(r'\b(?:User|Gebruiker|Utilisateur|Benutzer):', '', s)
    s = re.sub(r'^Self-photographed by\s+', '', s)
    s = s.replace('[[', '').replace(']]', '').replace('[', '').replace(']', '')
    s = re.sub(r'^[-:\s]+', '', s)
    # "Kolforn (Kolforn)": een herhaling tussen haakjes zegt niets
    s = re.sub(r'^(.+?)\s*\(\1\)', r'\1', s)
    s = re.sub(r'\(\s*\)', '', s)
    s = re.sub(r'\s+', ' ', s).strip(' ,;-')
    if len(s) > MAX:
        s = s[: MAX - 1].rsplit(' ', 1)[0].rstrip(' ,;(') + '…'
    return s or 'onbekend'


if __name__ == '__main__':
    path = Path(__file__).resolve().parent.parent / 'src' / 'data' / 'catalog-images.json'
    data = json.loads(path.read_text())
    changed = 0
    for img in data.values():
        clean = naam_maker(img.get('a', ''))
        if clean != img.get('a'):
            if '-v' in sys.argv:
                print(f"{img.get('a')!r} -> {clean!r}")
            img['a'] = clean
            changed += 1
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(changed, 'fotomakers opgeschoond')
