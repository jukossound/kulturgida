"""Importación periódica: Kulturklik -> limpiar -> MongoDB -> enriquecer con Wikidata."""
import asyncio
import logging
from datetime import datetime, timedelta, timezone

import httpx
from pymongo import ReplaceOne, UpdateMany, UpdateOne

from .config import settings
from .db import db
from .normalize import normalize_event
from .wikidata import fetch_facts, find_candidates, name_variants, pick_match

log = logging.getLogger("ingest")
lock = asyncio.Lock()  # impide dos importaciones a la vez
PAGE_SIZE = 500


async def fetch_all_events(client: httpx.AsyncClient) -> list[dict]:
    items, page, pages = [], 1, 1
    while page <= pages:
        r = await client.get(settings.kulturklik_url, timeout=60,
                             params={"_elements": PAGE_SIZE, "_page": page})
        r.raise_for_status()
        data = r.json()
        items += data["items"]
        pages, page = data["totalPages"], page + 1
    return items


async def store_events(raw_events: list[dict], now: datetime) -> dict:
    events, bad = [], 0
    for raw in raw_events:
        try:
            events.append({**normalize_event(raw), "updatedAt": now})
        except (KeyError, ValueError, TypeError) as error:
            bad += 1  # un evento mal formado no debe parar la importación entera
            log.warning("Evento %s descartado: %r", raw.get("id"), error)
    if not events:
        raise RuntimeError("Kulturklik no devolvió eventos válidos; se conserva lo que había")

    # Un local por cada combinación local + municipio. Se conserva lo que ya supiéramos de Wikidata.
    venues = {e["venueId"]: e for e in events if e["venueId"]}
    await db.venues.bulk_write([
        UpdateOne({"_id": vid}, {"$set": {
            "name": e["venueName"],
            "names": sorted({e["venueName"], e["venueNameEu"] or e["venueName"]}),
            "municipality": e["municipality"],
            "townLocation": e["location"],
        }}, upsert=True) for vid, e in venues.items()
    ])

    # upsert = si existe se reemplaza, si no existe se crea.
    await db.events.bulk_write([ReplaceOne({"_id": e["_id"]}, e, upsert=True) for e in events])

    # Lo que no ha venido en esta importación y aún no ha terminado es que se ha cancelado.
    # Los eventos pasados se conservan, porque pueden tener reseñas.
    today = now.date().isoformat()
    gone = await db.events.delete_many({"updatedAt": {"$lt": now}, "endDate": {"$gte": today}})
    return {"events": len(events), "venues": len(venues), "discarded": bad, "removed": gone.deleted_count}


async def enrich_venues(client: httpx.AsyncClient, now: datetime) -> int:
    """Consulta Wikidata solo para locales nuevos o revisados hace más de una semana."""
    pending = await db.venues.find({"$or": [
        {"wikidataCheckedAt": None}, {"wikidataCheckedAt": {"$lt": now - timedelta(days=7)}},
    ]}).to_list()
    if not pending:
        return 0
    names = sorted({v for venue in pending for n in venue["names"] for v in name_variants(n)})
    candidates = await find_candidates(client, names)
    matches = {v["_id"]: m for v in pending if (m := pick_match(v, candidates))}
    facts = await fetch_facts(client, sorted({m["wikidataId"] for m in matches.values()}))
    matches = {vid: m for vid, m in matches.items() if m["wikidataId"] in facts}  # fuera barrios, ríos...

    updates = []
    for venue in pending:
        match = matches.get(venue["_id"])
        updates.append(UpdateOne({"_id": venue["_id"]}, {"$set": {
            "wikidataCheckedAt": now,
            "wikidataId": match["wikidataId"] if match else None,
            "wikidata": facts[match["wikidataId"]] if match else None,
            "location": {"type": "Point", "coordinates": match["coordinates"]} if match else None,
        }}))
    await db.venues.bulk_write(updates)
    return len(matches)


async def copy_venue_locations() -> int:
    """Los eventos de un local localizado pasan de 'centro del municipio' a su punto exacto."""
    located = await db.venues.find({"location": {"$ne": None}}, {"location": 1}).to_list()
    if not located:
        return 0
    result = await db.events.bulk_write([
        UpdateMany({"venueId": v["_id"]}, {"$set": {"location": v["location"], "locationPrecision": "venue"}})
        for v in located
    ])
    return result.matched_count


async def run_ingest() -> dict:
    if lock.locked():
        return {"status": "already running"}
    async with lock:
        # Mongo guarda milisegundos; se recorta para que la comparación de updatedAt sea exacta.
        now = datetime.now(timezone.utc).replace(microsecond=0)
        result = {"startedAt": now, "status": "ok"}
        async with httpx.AsyncClient() as client:
            try:
                result |= await store_events(await fetch_all_events(client), now)
                await copy_venue_locations()  # con lo ya conocido, antes de preguntar a Wikidata
            except Exception as error:
                log.exception("Importación fallida")
                result |= {"status": "failed", "error": repr(error)}
            else:
                try:
                    result["newWikidataMatches"] = await enrich_venues(client, now)
                    result["eventsAtExactVenue"] = await copy_venue_locations()
                except Exception as error:  # sin Wikidata la app sigue funcionando
                    log.exception("Enriquecimiento con Wikidata fallido")
                    result |= {"status": "partial", "error": repr(error)}
        result["finishedAt"] = datetime.now(timezone.utc)
        await db.ingest_runs.insert_one(dict(result))
        log.info("Importación: %s", result)
        return result


async def ingest_if_stale() -> None:
    """Al arrancar: importa solo si los datos tienen más horas de las configuradas."""
    limit = datetime.now(timezone.utc) - timedelta(hours=settings.ingest_every_hours)
    if not await db.ingest_runs.find_one({"status": "ok", "startedAt": {"$gt": limit}}):
        await run_ingest()
