"""Servicio de catálogo: API REST de eventos y locales."""
import asyncio
import logging
import math
from contextlib import asynccontextmanager
from datetime import date
from typing import Annotated, Literal

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from fastapi import Depends, FastAPI, HTTPException, Query

from .config import settings
from .db import client, create_indexes, db
from .ingest import ingest_if_stale, run_ingest
from .models import Counted, EventDetail, EventPage, MapPlace, Venue

logging.basicConfig(level=logging.INFO)
logging.getLogger("httpx").setLevel(logging.WARNING)


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Lo de antes del yield se ejecuta al arrancar; lo de después, al apagar."""
    await create_indexes()
    scheduler = AsyncIOScheduler()
    scheduler.add_job(run_ingest, "interval", hours=settings.ingest_every_hours)
    scheduler.start()
    first_run = asyncio.create_task(ingest_if_stale())  # en segundo plano: la API responde ya
    yield
    first_run.cancel()
    scheduler.shutdown(wait=False)
    await client.close()


app = FastAPI(title="KulturGida Catalogue service", version="1.0.0", lifespan=lifespan)


def event_filters(
    from_: Annotated[date | None, Query(alias="from", description="Desde; por defecto, hoy")] = None,
    to: Annotated[date | None, Query(description="Hasta")] = None,
    category: Annotated[list[str] | None, Query(description="Slug de categoría; se puede repetir")] = None,
    town: Annotated[list[str] | None, Query(description="Slug de municipio; se puede repetir")] = None,
    free: Annotated[bool | None, Query(description="true = solo gratuitos")] = None,
    max_price: Annotated[float | None, Query(alias="maxPrice", ge=0)] = None,
    q: Annotated[str | None, Query(max_length=200, description="Texto libre")] = None,
    venue: Annotated[str | None, Query(description="Id de local")] = None,
    near: Annotated[str | None, Query(pattern=r"^-?\d+(\.\d+)?,-?\d+(\.\d+)?$", description="lat,lon")] = None,
    radius: Annotated[float, Query(gt=0, le=200, description="Radio en km para near")] = 10,
    ids: Annotated[str | None, Query(max_length=5000, description="Ids separados por comas (para la agenda)")] = None,
) -> dict:
    """Traduce los parámetros de la URL a una consulta de MongoDB. La comparten la lista y el mapa."""
    query: dict = {}
    if ids:
        query["_id"] = {"$in": ids.split(",")}
    if not ids or from_:
        # Un evento entra si se solapa con el rango: una exposición ya empezada sigue contando.
        query["endDate"] = {"$gte": (from_ or date.today()).isoformat()}
    if to:
        query["startDate"] = {"$lte": to.isoformat()}
    if category:
        query["category.slug"] = {"$in": category}
    if town:
        query["municipality.slug"] = {"$in": town}
    if free is not None:
        query["price.isFree"] = free
    if max_price is not None:
        query["price.min"] = {"$lte": max_price}
    if venue:
        query["venueId"] = venue
    if q:
        query["$text"] = {"$search": q}
    if near:
        lat, lon = map(float, near.split(","))
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            raise HTTPException(422, "near fuera de rango: usa lat,lon")
        # $centerSphere mide en radianes: km / radio de la Tierra
        query["location"] = {"$geoWithin": {"$centerSphere": [[lon, lat], radius / 6371]}}
    return query


Filters = Annotated[dict, Depends(event_filters)]


@app.get("/events", response_model=EventPage, tags=["catalogue"])
async def list_events(
    query: Filters,
    sort: Annotated[Literal["date", "relevance"], Query()] = "date",
    page: Annotated[int, Query(ge=1)] = 1,
    limit: Annotated[int, Query(ge=1, le=500)] = 20,
):
    # Primero lo que empieza hoy o después; las exposiciones que llevan años abiertas, al final.
    order: dict = {"ongoing": 1, "startDate": 1, "_id": 1}
    if "$text" in query and sort == "relevance":
        order = {"score": {"$meta": "textScore"}, "_id": 1}
    total = await db.events.count_documents(query)
    cursor = await db.events.aggregate([
        {"$match": query},
        {"$project": {"description": 0}},
        {"$addFields": {"ongoing": {"$lt": ["$startDate", date.today().isoformat()]}}},
        {"$sort": order},
        {"$skip": (page - 1) * limit},
        {"$limit": limit},
    ])
    return {"total": total, "page": page, "pages": math.ceil(total / limit), "items": await cursor.to_list()}


@app.get("/events/map", response_model=list[MapPlace], tags=["catalogue"])
async def map_places(query: Filters):
    """Eventos agrupados por punto del mapa: 'Kursaal: 12 eventos' en vez de 12 marcas encimadas."""
    cursor = await db.events.aggregate([
        {"$match": {**query, "$and": [{"location": {"$ne": None}}]}},
        {"$sort": {"startDate": 1, "_id": 1}},
        {"$group": {
            "_id": "$location.coordinates",
            "precision": {"$first": "$locationPrecision"},
            "venueName": {"$first": "$venueName"},
            "venueId": {"$first": "$venueId"},
            "municipality": {"$first": "$municipality"},
            "count": {"$sum": 1},
            "events": {"$firstN": {"n": 4, "input": {"id": "$_id", "title": "$title", "startDate": "$startDate"}}},
        }},
        {"$project": {"_id": 0, "coordinates": "$_id", "precision": 1, "venueName": 1, "venueId": 1,
                      "municipality": 1, "count": 1, "events": 1}},
        {"$sort": {"count": -1}},
    ])
    return await cursor.to_list()


@app.get("/events/{event_id}", response_model=EventDetail, tags=["catalogue"])
async def get_event(event_id: str):
    event = await db.events.find_one({"_id": event_id})
    if not event:
        raise HTTPException(404, "Evento no encontrado")
    return event


@app.get("/venues/{venue_id}", response_model=Venue, tags=["catalogue"])
async def get_venue(venue_id: str):
    venue = await db.venues.find_one({"_id": venue_id})
    if not venue:
        raise HTTPException(404, "Local no encontrado")
    return venue


async def count_by(field: str) -> list[dict]:
    """Agrupa los eventos vigentes por un campo y los cuenta (para rellenar los filtros)."""
    cursor = await db.events.aggregate([
        {"$match": {"endDate": {"$gte": date.today().isoformat()}, field: {"$ne": None}}},
        {"$group": {"_id": f"${field}.slug", "es": {"$first": f"${field}.es"},
                    "eu": {"$first": f"${field}.eu"}, "count": {"$sum": 1}}},
        {"$project": {"_id": 0, "slug": "$_id", "es": 1, "eu": 1, "count": 1}},
        {"$sort": {"count": -1, "slug": 1}},
    ])
    return await cursor.to_list()


@app.get("/categories", response_model=list[Counted], tags=["catalogue"])
async def list_categories():
    return await count_by("category")


@app.get("/towns", response_model=list[Counted], tags=["catalogue"])
async def list_towns():
    return await count_by("municipality")


# Rutas internas: el gateway no las publica, solo se alcanzan desde la red de Docker.
@app.post("/internal/ingest", include_in_schema=False)
async def ingest_now():
    return await run_ingest()


@app.get("/internal/events", include_in_schema=False)
async def all_events():
    """Todos los eventos vigentes con su descripción, para que el asistente construya su índice."""
    fields = {"title": 1, "description": 1, "category": 1, "municipality": 1, "venueName": 1,
              "startDate": 1, "endDate": 1, "price.isFree": 1}
    return await db.events.find({"endDate": {"$gte": date.today().isoformat()}}, fields).to_list()


@app.get("/health", include_in_schema=False)
async def health():
    await db.command("ping")
    last = await db.ingest_runs.find_one({}, {"_id": 0}, sort=[("startedAt", -1)])
    return {"status": "ok", "events": await db.events.estimated_document_count(), "lastIngest": last}
