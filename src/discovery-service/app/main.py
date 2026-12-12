"""Servicio de descubrimiento: asistente, búsqueda por significado y tiempo."""
import asyncio
import logging
import uuid
from contextlib import asynccontextmanager
from datetime import UTC, date, datetime
from typing import Annotated

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.responses import JSONResponse
from fastapi.security import HTTPBearer
from pydantic import BaseModel, Field
from pymongo import AsyncMongoClient

from . import assistant, clients, semantic
from .config import settings
from .llm import LLMUnavailable

logging.basicConfig(level=logging.INFO)
logging.getLogger("httpx").setLevel(logging.WARNING)
mongo = AsyncMongoClient(settings.mongo_url, tz_aware=True)
conversations = mongo[settings.mongo_db].conversations


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Índice TTL: MongoDB borra solo las conversaciones con 30 días sin uso.
    await conversations.create_index("updatedAt", expireAfterSeconds=30 * 24 * 3600)
    await conversations.create_index("userId")
    indexer = asyncio.create_task(semantic.keep_index_updated())
    yield
    indexer.cancel()
    await clients.http.aclose()
    await semantic.qdrant.close()
    await mongo.close()


app = FastAPI(title="KulturGida Discovery service", version="1.0.0", lifespan=lifespan)


@app.exception_handler(LLMUnavailable)
async def no_model(_, __):
    return JSONResponse({"detail": "El asistente no está disponible ahora mismo"}, 503)


@app.exception_handler(httpx.HTTPError)
async def no_service(_, error):
    logging.warning("Fallo de otro servicio: %r", error)
    return JSONResponse({"detail": "Un servicio necesario no responde"}, 502)


class Phrase(BaseModel):
    text: str = Field(min_length=1, max_length=300)


class Filters(BaseModel):
    q: str | None = None
    category: str | None = None
    town: str | None = None
    from_: str | None = Field(None, alias="from")
    to: str | None = None
    free: bool | None = None


class ChatMessage(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    conversationId: str | None = None


class ChatAnswer(BaseModel):
    conversationId: str
    reply: str
    events: list[dict] = Field(description="Fichas de los eventos citados, tomadas del catálogo")


class Weather(BaseModel):
    max: float
    min: float
    rainProbability: int | None
    code: int = Field(description="Código WMO del estado del cielo")


# El candado de /docs. Quien comprueba el token es el gateway, que pasa el id en x-user-id.
login = Depends(HTTPBearer(auto_error=False, scheme_name="bearerAuth"))
UserId = Annotated[str, Header(alias="x-user-id", include_in_schema=False)]


@app.post("/assistant/chat", response_model=ChatAnswer, tags=["assistant"], dependencies=[login])
async def chat(body: ChatMessage, user_id: UserId):
    """Un turno de conversación con el asistente."""
    conversation = {"_id": uuid.uuid4().hex, "userId": user_id, "messages": [], "seen": []}
    if body.conversationId:
        # Se busca por id Y dueño: nadie puede continuar ni leer la conversación de otra persona.
        conversation = await conversations.find_one({"_id": body.conversationId, "userId": user_id})
        if not conversation:
            raise HTTPException(404, "Conversación no encontrada")

    seen = set(conversation["seen"])
    question = {"role": "user", "content": body.message}
    raw = await assistant.chat([*conversation["messages"][-20:], question], user_id, seen)
    reply, ids = assistant.split_references(raw, seen)
    if not reply:
        raise LLMUnavailable
    events = await clients.get_events_by_id(ids)
    # Se guarda la respuesta con los [[id]]: así entiende después "guarda el segundo".
    await conversations.update_one(
        {"_id": conversation["_id"]},
        {"$push": {"messages": {"$each": [question, {"role": "assistant", "content": raw}], "$slice": -40}},
         "$set": {"userId": user_id, "seen": sorted(seen)[-300:], "updatedAt": datetime.now(UTC)}},
        upsert=True)
    return {"conversationId": conversation["_id"], "reply": reply, "events": events}


@app.post("/assistant/query", response_model=Filters, response_model_exclude_none=True, tags=["assistant"],
          dependencies=[login])
async def phrase_to_filters(body: Phrase, user_id: UserId):
    """Convierte una frase en filtros para /events."""
    return await assistant.phrase_to_filters(body.text)


@app.delete("/internal/conversations", status_code=204, include_in_schema=False)
async def delete_conversations(user_id: UserId):
    """Lo llama el servicio de usuarios cuando alguien borra su cuenta."""
    await conversations.delete_many({"userId": user_id})


@app.get("/search", tags=["discovery"])
async def search_by_meaning(
    q: Annotated[str, Query(min_length=1, max_length=200)],
    from_: Annotated[date | None, Query(alias="from")] = None,
    to: date | None = None,
    category: Annotated[list[str] | None, Query()] = None,
    town: Annotated[list[str] | None, Query()] = None,
    free: bool | None = None,
    venue: str | None = None,
    near: str | None = None,
    radius: float | None = None,
) -> dict:
    """Búsqueda por significado. Devuelve los 24 eventos más cercanos a la idea."""
    start = (from_ or date.today()).isoformat()
    by_place = venue or near  # estos dos filtros solo los sabe aplicar el catálogo: se piden más candidatos
    ids = await semantic.search_ids(q, limit=280 if by_place else 24, start=start, end=to.isoformat() if to else None,
                                    categories=category, towns=town, free=free)
    if ids and by_place:
        params = {"ids": ",".join(ids), "limit": 500, "venue": venue, "near": near, "radius": radius}
        page = await clients.get_events({k: v for k, v in params.items() if v})
        allowed = {e["id"] for e in page["items"]}
        ids = [i for i in ids if i in allowed]
    events = await clients.get_events_by_id(ids[:24])
    return {"total": len(events), "page": 1, "pages": 1, "items": events}


@app.get("/events/{event_id}/similar", tags=["discovery"])
async def similar(event_id: str) -> list[dict]:
    """Eventos parecidos a uno dado."""
    return await semantic.similar_events(event_id)


@app.get("/weather", response_model=Weather | None, tags=["discovery"])
async def weather(
    lat: Annotated[float, Query(ge=41, le=45)], lon: Annotated[float, Query(ge=-5, le=1)], date: date,
):
    """Previsión de Open-Meteo para un punto y un día (null si la fecha queda fuera de alcance)."""
    return await clients.get_weather(lat, lon, date)


@app.get("/health", include_in_schema=False)
async def health():
    return {"status": "ok"}
