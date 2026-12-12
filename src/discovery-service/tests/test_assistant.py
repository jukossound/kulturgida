"""Pruebas de lo que decide nuestro código, sin llamar al modelo de lenguaje."""
import asyncio
from datetime import date

import pytest

from app import assistant, clients

TOWNS = [
    {"slug": "bilbao", "es": "Bilbao", "eu": "Bilbao"},
    {"slug": "donostia-san-sebastian", "es": "Donostia / San Sebastián", "eu": "Donostia / San Sebastián"},
    {"slug": "vitoria-gasteiz", "es": "Vitoria-Gasteiz", "eu": "Vitoria-Gasteiz"},
]


@pytest.fixture(autouse=True)
def lists(monkeypatch):
    async def get_list(name):
        return TOWNS if name == "towns" else [{"slug": "teatro", "es": "Teatro"}]
    monkeypatch.setattr(clients, "get_list", get_list)


@pytest.mark.parametrize("name,slug", [
    ("Bilbao", "bilbao"), ("san sebastian", "donostia-san-sebastian"), ("Donosti", "donostia-san-sebastian"),
    ("Vitoria", "vitoria-gasteiz"), ("Madrid", None), ("", None), ("a", None),
])
def test_find_town(name, slug):
    assert clients.find_town(name, TOWNS) == slug


def test_clean_filters_drops_invalid_values():
    raw = {"q": " jazz ", "category": "inventada", "town": "Vitoria", "from": "2026-12-20", "to": "ayer", "free": "sí"}
    assert asyncio.run(assistant.clean_filters(raw)) == {"q": "jazz", "town": "vitoria-gasteiz", "from": "2026-12-20"}


def test_category_name_is_not_free_text():
    assert asyncio.run(assistant.clean_filters({"q": "Teatros"})) == {"category": "teatro"}
    assert asyncio.run(assistant.clean_filters({"q": "jazz"})) == {"q": "jazz"}
    assert asyncio.run(assistant.clean_filters({"q": "teatre", "category": "teatro"})) == {"category": "teatro"}


def test_calendar_weekend():
    assert "del 2026-12-12 al 2026-12-13" in assistant.calendar_text(date(2026, 12, 12))  # sábado
    assert "del 2026-12-13 al 2026-12-13" in assistant.calendar_text(date(2026, 12, 13))  # domingo
    assert "del 2026-12-19 al 2026-12-20" in assistant.calendar_text(date(2026, 12, 14))  # lunes


def test_references_only_accept_seen_events():
    text, ids = assistant.split_references("Ve a **Jazz** [[123]] o a esto [[999]], y Jazz [[123]].", {"123"})
    assert text == "Ve a Jazz o a esto, y Jazz."
    assert ids == ["123"]
    assert assistant.split_references("* Jazz ([[123]]): bien", {"123"})[0] == "• Jazz: bien"


def test_unknown_event_cannot_be_saved(monkeypatch):
    async def fail(*_):
        raise AssertionError("no debería guardar")
    monkeypatch.setattr(clients, "save_to_agenda", fail)
    result = asyncio.run(assistant.run_tool("save_to_agenda", {"event_id": "999", "status": "going"}, "u", {"123"}))
    assert "error" in result
