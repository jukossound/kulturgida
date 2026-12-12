"""Forma de las respuestas. FastAPI las usa para validar y para generar la documentación OpenAPI."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Doc(BaseModel):
    """En MongoDB la clave se llama _id; hacia fuera la mostramos como id."""
    model_config = ConfigDict(populate_by_name=True)


class Text(BaseModel):
    es: str | None = None
    eu: str | None = None


class Named(Text):
    slug: str


class Counted(Named):
    count: int


class Point(BaseModel):
    type: Literal["Point"] = "Point"
    coordinates: list[float] = Field(description="[longitud, latitud]")


class Price(BaseModel):
    text: str | None
    min: float | None
    isFree: bool | None = Field(description="null = la fuente no lo aclara")


class EventSummary(Doc):
    id: str = Field(validation_alias="_id")
    title: Text
    category: Named
    startDate: str
    endDate: str
    schedule: str | None
    price: Price
    municipality: Named | None
    venueId: str | None
    venueName: str | None
    location: Point | None
    locationPrecision: Literal["venue", "municipality"] | None
    images: list[str]
    online: bool


class EventDetail(EventSummary):
    description: Text
    sourceUrl: str | None
    purchaseUrl: str | None


class EventPage(BaseModel):
    total: int
    page: int
    pages: int
    items: list[EventSummary]


class MapEvent(BaseModel):
    id: str
    title: Text
    startDate: str


class MapPlace(BaseModel):
    coordinates: list[float]
    precision: Literal["venue", "municipality"]
    venueName: str | None
    venueId: str | None
    municipality: Named | None
    count: int
    events: list[MapEvent] = Field(description="Los primeros, para la ventanita del mapa")


class WikidataFacts(BaseModel):
    description: Text
    image: str | None
    website: str | None
    inceptionYear: int | None


class Venue(Doc):
    id: str = Field(validation_alias="_id")
    name: str
    municipality: Named
    location: Point | None = None
    wikidataId: str | None = None
    wikidata: WikidataFacts | None = None
