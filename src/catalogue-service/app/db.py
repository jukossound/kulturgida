"""Conexión a MongoDB e índices."""
from pymongo import ASCENDING, GEOSPHERE, TEXT, AsyncMongoClient

from .config import settings

client = AsyncMongoClient(settings.mongo_url)
db = client[settings.mongo_db]


async def create_indexes() -> None:
    """Un índice evita recorrer todos los eventos en cada búsqueda. Crearlo dos veces no hace nada."""
    await db.events.create_index([("startDate", ASCENDING), ("endDate", ASCENDING)])
    await db.events.create_index("category.slug")
    await db.events.create_index("municipality.slug")
    await db.events.create_index("venueId")
    await db.events.create_index([("location", GEOSPHERE)])
    # default_language "none": hay textos en dos idiomas, así que no se aplican reglas de uno solo.
    await db.events.create_index(
        [("title.es", TEXT), ("title.eu", TEXT), ("venueName", TEXT),
         ("municipality.es", TEXT), ("description.es", TEXT), ("description.eu", TEXT)],
        weights={"title.es": 10, "title.eu": 10, "venueName": 5, "municipality.es": 3},
        default_language="none",
        name="event_text",
    )
