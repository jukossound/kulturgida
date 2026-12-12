"""Búsqueda por significado con Qdrant, una base de datos de vectores."""
import asyncio
import hashlib
import logging
import uuid
from datetime import date

from qdrant_client import AsyncQdrantClient, models

from .clients import get_events_by_id, http
from .config import settings
from .embeddings import SIZE, embed_passages, embed_query

log = logging.getLogger(__name__)
qdrant = AsyncQdrantClient(url=settings.qdrant_url, timeout=20)
COLLECTION = "events"


def point_id(event_id: str) -> str:
    """Qdrant exige números o UUID como identificador; este es siempre el mismo para cada evento."""
    return str(uuid.uuid5(uuid.NAMESPACE_URL, event_id))


def event_text(event: dict) -> str:
    """El texto que representa al evento, en los dos idiomas."""
    title, description = event["title"], event.get("description") or {}
    town = event.get("municipality") or {}
    parts = [title.get("es"), title.get("eu"), event["category"]["es"], event["category"]["eu"],
             event.get("venueName"), town.get("es"),
             (description.get("es") or "")[:700], (description.get("eu") or "")[:400]]
    return ". ".join(p for p in parts if p)


def payload(event: dict) -> dict:
    """Datos que acompañan al vector para poder filtrar a la vez que se busca."""
    data = {
        "eventId": event["_id"], "category": event["category"]["slug"],
        "town": (event.get("municipality") or {}).get("slug"),
        "startDate": event["startDate"], "endDate": event["endDate"],
        "isFree": event["price"].get("isFree"),
    }
    # Huella del contenido: si no cambia, no hace falta volver a calcular el vector.
    data["hash"] = hashlib.sha256(f"{event_text(event)}{data}".encode()).hexdigest()
    return data


async def update_index() -> int:
    """Pone Qdrant al día con el catálogo. Devuelve cuántos eventos tiene el catálogo."""
    if not await qdrant.collection_exists(COLLECTION):
        await qdrant.create_collection(
            COLLECTION, vectors_config=models.VectorParams(size=SIZE, distance=models.Distance.COSINE))
    response = await http.get(f"{settings.catalogue_url}/internal/events", timeout=60)
    response.raise_for_status()
    events = {point_id(e["_id"]): e for e in response.json()}
    if not events:
        return 0  # el catálogo aún está importando: no se toca nada

    known: dict[str, str] = {}
    offset = None
    while True:
        points, offset = await qdrant.scroll(COLLECTION, limit=1000, offset=offset, with_payload=["hash"])
        known |= {str(p.id): p.payload["hash"] for p in points}
        if offset is None:
            break

    gone = [i for i in known if i not in events]
    if gone:
        await qdrant.delete(COLLECTION, points_selector=gone)
    changed = [(i, e) for i, e in events.items() if known.get(i) != payload(e)["hash"]]
    for start in range(0, len(changed), 64):
        batch = changed[start:start + 64]
        # Calcular vectores ocupa la CPU: en otro hilo, para que el servicio siga respondiendo.
        vectors = await asyncio.to_thread(embed_passages, [event_text(e) for _, e in batch])
        await qdrant.upsert(COLLECTION, points=[
            models.PointStruct(id=i, vector=v, payload=payload(e))
            for (i, e), v in zip(batch, vectors, strict=True)])
    log.info("Índice semántico: %d eventos, %d nuevos o cambiados, %d retirados", len(events), len(changed), len(gone))
    return len(events)


async def keep_index_updated() -> None:
    while True:
        ready = 0
        try:
            ready = await update_index()
        except Exception as error:  # que un fallo puntual no pare las siguientes actualizaciones
            log.warning("No se ha podido actualizar el índice: %s", error)
        await asyncio.sleep(3600 if ready else 20)


def build_filter(categories=None, towns=None, start: str | None = None, end: str | None = None,
                 free: bool | None = None) -> models.Filter:
    must: list = [models.FieldCondition(key="endDate", range=models.DatetimeRange(gte=start or date.today().isoformat()))]
    if end:
        must.append(models.FieldCondition(key="startDate", range=models.DatetimeRange(lte=end)))
    if categories:
        must.append(models.FieldCondition(key="category", match=models.MatchAny(any=categories)))
    if towns:
        must.append(models.FieldCondition(key="town", match=models.MatchAny(any=towns)))
    if free is not None:
        must.append(models.FieldCondition(key="isFree", match=models.MatchValue(value=free)))
    return models.Filter(must=must)


async def search_ids(text: str, limit: int = 60, **filters) -> list[str]:
    """Ids de los eventos cuyo vector está más cerca del de la pregunta."""
    vector = await asyncio.to_thread(embed_query, text)
    result = await qdrant.query_points(COLLECTION, query=vector, query_filter=build_filter(**filters),
                                       limit=limit, with_payload=["eventId"])
    return [p.payload["eventId"] for p in result.points]


async def similar_events(event_id: str, count: int = 4) -> list[dict]:
    """Los más parecidos a un evento dado, sin repetir otras funciones del mismo espectáculo."""
    found = await qdrant.retrieve(COLLECTION, [point_id(event_id)], with_payload=False)
    if not found:
        return []
    result = await qdrant.query_points(COLLECTION, query=point_id(event_id), query_filter=build_filter(),
                                       limit=30, with_payload=["eventId"])
    events = await get_events_by_id([event_id, *(p.payload["eventId"] for p in result.points)])
    if not events or events[0]["id"] != event_id:
        return []

    def name(event: dict) -> str:
        return (event["title"]["es"] or event["title"]["eu"] or "").lower()[:25]

    seen, chosen = {name(events[0])}, []
    for event in events[1:]:
        if name(event) not in seen:
            seen.add(name(event))
            chosen.append(event)
    return chosen[:count]
