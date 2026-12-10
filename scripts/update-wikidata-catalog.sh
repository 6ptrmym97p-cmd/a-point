#!/bin/sh
# Ververst src/data/catalog-wikidata.json vanuit Wikidata (CC0). Draai vanuit de projectmap.
set -e
TMP=$(mktemp -d)
curl -s -G https://query.wikidata.org/sparql --data-urlencode query@scripts/wikidata-cheeses.rq \
  -H "Accept: application/sparql-results+json" -A "a-point-catalog/1.0" --max-time 120 -o "$TMP/wd.json"
python3 scripts/build-wikidata-catalog.py "$TMP/wd.json" src/data/catalog.json src/data/catalog-wikidata.json
# Daarna de kazen die de lijst hierboven mist (zonder land of Nederlandse/Engelse naam), zonder dubbelen.
python3 scripts/build-wikidata-meer.py --ophalen
