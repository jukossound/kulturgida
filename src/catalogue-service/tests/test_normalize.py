import pytest

from app.normalize import html_to_text, normalize_event, parse_price, slugify
from app.wikidata import name_variants, pick_match


@pytest.mark.parametrize("text, minimum, free", [
    ("16 / 32 €", 16, False),
    ("9,50€/19€", 9.5, False),
    ("28,95 / 30,95 €", 28.95, False),
    ("Gratis (con invitación)", 0, True),
    ("Gratuito. Con inscripción previa", 0, True),
    ("6 € (gratis menores de 12 años)", 6, False),
    ("0 €", 0, True),
    ("Inscripción", None, None),
    (None, None, None),
])
def test_price(text, minimum, free):
    price = parse_price(text)
    assert (price["min"], price["isFree"]) == (minimum, free)


def test_slug():
    assert slugify("Donostia / San Sebastián") == "donostia-san-sebastian"


def test_html_is_removed():
    html = "<p>Hola&nbsp;<b>mundo</b></p><script>alert(1)</script><iframe src='x'></iframe><p>Fin</p>"
    assert html_to_text(html) == "Hola mundo\nFin"


RAW = {"id": "1", "typeEs": "Concierto", "nameEs": "Jazz", "startDate": "2026-12-12T00:00:00Z",
       "municipalityEs": "Bilbao", "municipalityLatitude": "43.25", "municipalityLongitude": "-2.92",
       "establishmentEs": "Bilborock"}


def test_event():
    event = normalize_event(RAW)
    assert event["title"] == {"es": "Jazz", "eu": "Jazz"}  # falta el euskera: se usa el castellano
    assert event["endDate"] == event["startDate"] == "2026-12-12"
    assert event["location"]["coordinates"] == [-2.92, 43.25]  # longitud primero
    assert event["venueId"] == "bilborock--bilbao"


def test_event_without_town_or_venue():
    event = normalize_event({"id": "2", "nameEs": "Online", "typeEs": "Otro", "startDate": "2026-12-12T00:00:00Z"})
    assert event["venueId"] is event["location"] is event["municipality"] is None


def test_wikidata_ignores_far_homonyms():
    venue = {"names": ["Teatro Principal"], "townLocation": {"coordinates": [-2.67, 42.85]}}
    near = {"wikidataId": "Q1", "coordinates": [-2.671, 42.846]}
    far = {"wikidataId": "Q2", "coordinates": [-0.48, 38.34]}
    assert pick_match(venue, {"Teatro Principal": [far, near]}) == near
    assert pick_match(venue, {"Teatro Principal": [far]}) is None


def test_wikidata_names():
    assert "Kursaal" in name_variants("Kursaal - Sala Kubo")
    assert "Deusto" not in name_variants("Biblioteca de Bilbao (Deusto)")  # es el barrio, no el local
    assert name_variants("Ayuntamiento") == set()  # demasiado genérico
