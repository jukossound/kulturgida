"""Convierte un evento tal y como llega de Kulturklik en el documento que guardamos.

Son funciones puras (mismo dato de entrada -> mismo resultado, sin red ni base de datos),
por eso se pueden probar fácilmente en tests/test_normalize.py.
"""
import re
import unicodedata

from bs4 import BeautifulSoup

# Un número seguido de €, o de otros precios separados por "/" que acaban en €: "10 / 12 €"
PRICE = re.compile(r"(\d+(?:[.,]\d{1,2})?)(?=(?:\s*/\s*\d+(?:[.,]\d{1,2})?)*\s*€)")
FREE = re.compile(r"\b(gratis|gratuit\w*|doan|entrada libre)\b", re.IGNORECASE)


def slugify(text: str) -> str:
    """'Donostia / San Sebastián' -> 'donostia-san-sebastian' (sirve para URLs y filtros)."""
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def html_to_text(html: str | None) -> str:
    """Se guarda solo texto. El HTML ajeno podría traer scripts o iframes (riesgo de XSS)."""
    if not html:
        return ""
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "iframe"]):
        tag.decompose()
    for br in soup.find_all("br"):
        br.replace_with("\n")
    for block in soup.find_all(["p", "li", "div", "h1", "h2", "h3", "h4"]):
        block.append("\n")
    lines = (" ".join(line.split()) for line in soup.get_text().splitlines())
    return "\n".join(line for line in lines if line)


def parse_price(text: str | None) -> dict:
    """'16 / 32 €' -> {min: 16.0, isFree: False}.  isFree es None cuando no se sabe."""
    text = (text or "").strip()
    amounts = [float(a.replace(",", ".")) for a in PRICE.findall(text)]
    if amounts:
        return {"text": text, "min": min(amounts), "isFree": max(amounts) == 0}
    if FREE.search(text):
        return {"text": text, "min": 0.0, "isFree": True}
    return {"text": text or None, "min": None, "isFree": None}


def bilingual(raw: dict, field: str) -> dict:
    """Junta nameEs/nameEu en {es, eu}. Si falta un idioma se usa el otro."""
    es = (raw.get(f"{field}Es") or "").strip()
    eu = (raw.get(f"{field}Eu") or "").strip()
    return {"es": es or eu, "eu": eu or es}


def normalize_event(raw: dict) -> dict:
    title, category = bilingual(raw, "name"), bilingual(raw, "type")
    town, description = bilingual(raw, "municipality"), bilingual(raw, "description")
    venue = bilingual(raw, "establishment")
    if not venue["es"]:
        venue = bilingual(raw, "place")

    lat, lon = raw.get("municipalityLatitude"), raw.get("municipalityLongitude")
    # GeoJSON pone primero la longitud y después la latitud.
    location = {"type": "Point", "coordinates": [float(lon), float(lat)]} if lat and lon else None
    has_venue = bool(venue["es"] and town["es"])

    return {
        "_id": raw["id"],  # el id de Kulturklik es nuestra clave: reimportar no duplica
        "title": title,
        "description": {k: html_to_text(v) for k, v in description.items()},
        "category": {"slug": slugify(category["es"]), **category},
        # Fechas como 'AAAA-MM-DD': la fuente da días, no instantes, y así no hay líos de zona horaria.
        "startDate": raw["startDate"][:10],
        "endDate": (raw.get("endDate") or raw["startDate"])[:10],
        "schedule": raw.get("openingHoursEs") or None,
        "price": parse_price(raw.get("priceEs")),
        "municipality": {"slug": slugify(town["es"]), **town} if town["es"] else None,
        "venueId": f"{slugify(venue['es'])}--{slugify(town['es'])}" if has_venue else None,
        "venueName": venue["es"] or None,
        "venueNameEu": venue["eu"] or None,
        "location": location,
        "locationPrecision": "municipality" if location else None,
        "images": [i["imageUrl"] for i in raw.get("images") or []
                   if (i.get("imageUrl") or "").startswith("https://")],
        "sourceUrl": raw.get("sourceUrlEs") or raw.get("urlEventEs") or None,
        "purchaseUrl": raw.get("purchaseUrlEs") or None,
        "online": bool(raw.get("online")),
    }
