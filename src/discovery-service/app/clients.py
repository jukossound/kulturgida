"""Llamadas a los otros servicios y a Open-Meteo."""
import time
import unicodedata
from datetime import date, timedelta

import httpx

from .config import settings

http = httpx.AsyncClient(timeout=10)


async def get_events(params: dict) -> dict:
    response = await http.get(f"{settings.catalogue_url}/events", params=params)
    response.raise_for_status()
    return response.json()


async def get_events_by_id(ids: list[str]) -> list[dict]:
    """Fichas en el mismo orden en que se piden. Las que ya no existan se omiten."""
    if not ids:
        return []
    page = await get_events({"ids": ",".join(ids), "limit": 500})
    found = {event["id"]: event for event in page["items"]}
    return [found[i] for i in ids if i in found]


async def get_event(event_id: str) -> dict | None:
    # El identificador lo escribe el modelo: se comprueba antes de ponerlo en una dirección.
    if not event_id.isalnum():
        return None
    response = await http.get(f"{settings.catalogue_url}/events/{event_id}")
    if response.status_code == 404:
        return None
    response.raise_for_status()
    return response.json()


_lists: dict[str, tuple[float, list[dict]]] = {}


async def get_list(name: str) -> list[dict]:
    """Categorías o municipios, recordados 10 minutos."""
    saved = _lists.get(name)
    if saved and time.monotonic() - saved[0] < 600:
        return saved[1]
    response = await http.get(f"{settings.catalogue_url}/{name}")
    response.raise_for_status()
    _lists[name] = (time.monotonic(), response.json())
    return _lists[name][1]


def _plain(text: str) -> str:
    """'Donostia / San Sebastián' -> 'donostia / san sebastian'"""
    text = unicodedata.normalize("NFD", text.lower())
    return "".join(c for c in text if unicodedata.category(c) != "Mn").strip()


def find_town(name: str, towns: list[dict]) -> str | None:
    """Busca el municipio aunque se escriba a medias o en el otro idioma ('Vitoria', 'Donosti')."""
    wanted = _plain(name)
    if not wanted:
        return None
    names = [(town["slug"], _plain(f"{town['slug']}|{town['es'] or ''}|{town['eu'] or ''}")) for town in towns]
    exact = [slug for slug, text in names if wanted in text.split("|")]
    return (exact or [slug for slug, text in names if len(wanted) > 3 and wanted in text] or [None])[0]


_weather: dict[tuple, tuple[float, dict | None]] = {}


async def get_weather(lat: float, lon: float, day: date) -> dict | None:
    """Previsión de un día. Open-Meteo llega a 16 días; más allá no hay dato."""
    if not date.today() <= day <= date.today() + timedelta(days=15):
        return None
    key = (round(lat, 2), round(lon, 2), day)  # mismo tiempo para todo lo que esté a 1 km
    saved = _weather.get(key)
    if saved and time.monotonic() - saved[0] < 3600:
        return saved[1]
    response = await http.get(settings.open_meteo_url, params={
        "latitude": key[0], "longitude": key[1], "timezone": "Europe/Madrid",
        "start_date": day.isoformat(), "end_date": day.isoformat(),
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code",
    })
    response.raise_for_status()
    daily = response.json()["daily"]
    result = None
    if daily["temperature_2m_max"][0] is not None:
        result = {
            "max": daily["temperature_2m_max"][0],
            "min": daily["temperature_2m_min"][0],
            "rainProbability": daily["precipitation_probability_max"][0],
            "code": daily["weather_code"][0] or 0,
        }
    if len(_weather) > 2000:
        _weather.clear()
    _weather[key] = (time.monotonic(), result)
    return result


async def get_me(user_id: str) -> dict:
    response = await http.get(f"{settings.users_url}/me", headers={"x-user-id": user_id})
    response.raise_for_status()
    return response.json()


async def get_agenda(user_id: str) -> list[dict]:
    response = await http.get(f"{settings.users_url}/me/agenda", headers={"x-user-id": user_id})
    response.raise_for_status()
    return response.json()


async def save_to_agenda(user_id: str, event_id: str, status: str) -> None:
    response = await http.put(f"{settings.users_url}/me/agenda/{event_id}", json={"status": status},
                              headers={"x-user-id": user_id})
    response.raise_for_status()


async def remove_from_agenda(user_id: str, event_id: str) -> None:
    response = await http.delete(f"{settings.users_url}/me/agenda/{event_id}", headers={"x-user-id": user_id})
    response.raise_for_status()
