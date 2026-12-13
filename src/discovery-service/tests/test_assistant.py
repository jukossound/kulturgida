"""Pruebas de lo que decide nuestro código, sin llamar al modelo de lenguaje."""
import asyncio
from datetime import date
from types import SimpleNamespace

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


def test_model_that_never_answers_still_shows_events(monkeypatch):
    """El modelo solo pide herramientas, también en la última ronda: la persona ve los eventos, no un error."""
    call = SimpleNamespace(id="1", function=SimpleNamespace(name="search_events", arguments="{}"))
    message = SimpleNamespace(content=None, tool_calls=[call], model_dump=lambda **_: {"role": "assistant"})
    offered = []

    async def complete(messages, tools, *_):
        offered.append(tools)
        return message

    async def run_tool(name, arguments, user_id, seen):
        return {"events": [{"id": "123"}, {"id": "456"}]}

    async def get_me(_):
        return {"language": "en"}

    monkeypatch.setattr(assistant, "complete", complete)
    monkeypatch.setattr(assistant, "run_tool", run_tool)
    monkeypatch.setattr(clients, "get_me", get_me)
    reply = asyncio.run(assistant.chat([{"role": "user", "content": "plans for today"}], "u", set()))
    assert reply.startswith("This is what I have found:") and "[[123]]" in reply
    assert len(offered) == assistant.MAX_ROUNDS and offered[-1] is None  # en la última no se ofrecen herramientas


def test_get_events_reads_descriptions_of_known_events_only(monkeypatch):
    async def get_event(event_id):
        return {"id": event_id, "title": {"es": "Jazz", "eu": None}, "category": {"slug": "concierto"},
                "startDate": "2026-12-13", "endDate": "2026-12-13", "schedule": None, "venueName": None,
                "price": {"isFree": True, "text": None}, "municipality": None,
                "description": {"es": "Un trío", "eu": None}}
    monkeypatch.setattr(clients, "get_event", get_event)
    result = asyncio.run(assistant.run_tool("get_events", {"event_ids": ["123", "999"]}, "u", {"123"}))
    assert [(e["id"], e["description"]) for e in result["events"]] == [("123", "Un trío")]
    assert "error" in asyncio.run(assistant.run_tool("get_events", {"event_ids": ["999"]}, "u", {"123"}))


@pytest.mark.parametrize("text,language", [
    ("¿Qué puedo hacer hoy?", "es"), ("¿Qué hay hoy en Euskadi?", "es"), ("Zer egin dezaket gaur?", "eu"),
    ("What can I do today?", "en"), ("Free concerts in Bilbao this weekend", "en"), ("jazz Bilbao", None),
])
def test_language_of(text, language):
    assert assistant.language_of(text) == language


@pytest.mark.parametrize("wanted,limit", [(None, 10), (15, 15), (500, 20), (-3, 1), ("muchos", 10)])
def test_search_limit_is_bounded(monkeypatch, wanted, limit):
    asked = []

    async def get_events(params):
        asked.append(params["limit"])
        return {"total": 0, "items": []}
    monkeypatch.setattr(clients, "get_events", get_events)
    asyncio.run(assistant.run_tool("search_events", {"limit": wanted}, "u", set()))
    assert asked == [limit]
