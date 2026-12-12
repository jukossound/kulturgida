"""Web de Datos: relaciona nuestros locales con entidades de Wikidata mediante SPARQL.

1. find_candidates: pregunta por lotes "¿qué entidades con coordenadas se llaman así?"
2. pick_match:      acepta solo las que están cerca del municipio (hay muchos "Teatro Principal")
3. fetch_facts:     pide descripción, imagen, web y año, y descarta lo que no es un local
                    (un barrio, un río o una estación pueden llamarse igual)

Preferimos enlazar menos y bien: un dato equivocado es peor que un dato que falta.
"""
import asyncio
import json
import logging
import math
import re

import httpx

from .config import settings
from .normalize import slugify

log = logging.getLogger("wikidata")
BATCH = 100
MAX_KM = 5
# Nombres que existen en casi todos los pueblos: solos no identifican a ningún local.
GENERIC = {"ayuntamiento", "udaletxea", "casa-consistorial", "casa-de-cultura", "kultur-etxea",
           "herri-antzokia", "biblioteca", "biblioteca-municipal", "liburutegia", "udal-liburutegia",
           "polideportivo", "fronton", "frontoia", "plaza", "iglesia", "eliza"}
# Clases de Wikidata que no son locales: población, entidad administrativa, barrio, curso de agua,
# estación, montaña y estación meteorológica.
NOT_A_VENUE = "wd:Q486972 wd:Q56061 wd:Q123705 wd:Q355304 wd:Q12819564 wd:Q719456 wd:Q8502 wd:Q190107"


async def sparql(client: httpx.AsyncClient, query: str) -> list[dict]:
    """Lanza una consulta. Wikidata falla a ratos, así que se reintenta con esperas crecientes."""
    for attempt in range(4):
        try:
            r = await client.post(
                settings.wikidata_url, data={"query": query}, timeout=65,
                headers={"Accept": "application/sparql-results+json", "User-Agent": settings.user_agent},
            )
            r.raise_for_status()
            return [{k: v["value"] for k, v in row.items()} for row in r.json()["results"]["bindings"]]
        except (httpx.HTTPError, ValueError) as error:
            if attempt == 3:
                raise
            log.warning("Wikidata falló (%s), reintento %s", error, attempt + 1)
            await asyncio.sleep(3 * 2**attempt)
    return []


def name_variants(name: str) -> set[str]:
    """'Kursaal - Sala Kubo' -> también 'Kursaal'. Lo que va entre paréntesis se quita: suele ser el barrio."""
    plain = re.sub(r"\s*\(.*?\)", "", name).strip()
    options = {name, plain} | {re.split(r"\s+-\s+|,", o)[0].strip() for o in (name, plain)}
    return {o for o in options if len(o) > 3 and slugify(o) not in GENERIC}


def distance_km(a: list[float], b: list[float]) -> float:
    """Distancia aproximada entre dos puntos [lon, lat]; de sobra a esta escala."""
    dx = (a[0] - b[0]) * math.cos(math.radians(a[1]))
    return 111 * math.hypot(dx, a[1] - b[1])


def pick_match(venue: dict, candidates: dict[str, list[dict]]) -> dict | None:
    if not venue.get("townLocation"):
        return None
    town = venue["townLocation"]["coordinates"]
    options = [c for n in venue["names"] for v in name_variants(n) for c in candidates.get(v, [])]
    near = [c for c in options if distance_km(town, c["coordinates"]) <= MAX_KM]
    return min(near, key=lambda c: distance_km(town, c["coordinates"]), default=None)


async def find_candidates(client: httpx.AsyncClient, names: list[str]) -> dict[str, list[dict]]:
    found: dict[str, list[dict]] = {}
    for i in range(0, len(names), BATCH):
        # json.dumps pone las comillas y escapa caracteres: evita inyectar texto en la consulta.
        values = " ".join(f"{json.dumps(n, ensure_ascii=False)}@{lang}"
                          for n in names[i:i + BATCH] for lang in ("es", "eu", "en", "mul"))
        rows = await sparql(client, f"""
            SELECT ?name ?venue ?coord WHERE {{
              VALUES ?name {{ {values} }}
              ?venue rdfs:label|skos:altLabel ?name ;   # nombre oficial o alternativo
                     wdt:P625 ?coord .                  # P625 = coordenadas
            }}""")
        for row in rows:
            m = re.match(r"Point\((\S+) (\S+)\)", row["coord"])
            if m:
                found.setdefault(row["name"], []).append({
                    "wikidataId": row["venue"].rsplit("/", 1)[-1],
                    "coordinates": [float(m[1]), float(m[2])],
                })
    return found


async def fetch_facts(client: httpx.AsyncClient, ids: list[str]) -> dict[str, dict]:
    facts: dict[str, dict] = {}
    for i in range(0, len(ids), BATCH):
        rows = await sparql(client, f"""
            SELECT ?venue ?es ?eu ?image ?website ?inception WHERE {{
              VALUES ?venue {{ {" ".join("wd:" + q for q in ids[i:i + BATCH])} }}
              FILTER NOT EXISTS {{                       # P31 = es un, P279 = subclase de
                VALUES ?other {{ {NOT_A_VENUE} }}
                ?venue wdt:P31/wdt:P279* ?other .
              }}
              OPTIONAL {{ ?venue schema:description ?es FILTER(LANG(?es) = "es") }}
              OPTIONAL {{ ?venue schema:description ?eu FILTER(LANG(?eu) = "eu") }}
              OPTIONAL {{ ?venue wdt:P18  ?image }}      # P18  = imagen
              OPTIONAL {{ ?venue wdt:P856 ?website }}    # P856 = web oficial
              OPTIONAL {{ ?venue wdt:P571 ?inception }}  # P571 = fecha de creación
            }}""")
        for row in rows:
            year = re.match(r"\d{4}", row.get("inception", ""))
            facts.setdefault(row["venue"].rsplit("/", 1)[-1], {
                "description": {"es": row.get("es"), "eu": row.get("eu")},
                "image": (row.get("image") or "").replace("http://", "https://") or None,
                "website": row.get("website"),
                "inceptionYear": int(year[0]) if year else None,
            })
    return facts
