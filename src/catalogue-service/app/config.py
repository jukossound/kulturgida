"""Configuración: se lee de variables de entorno, nunca se escribe en el código."""
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    mongo_url: str = "mongodb://localhost:27017"
    mongo_db: str = "kulturgida"
    ingest_every_hours: int = 6
    kulturklik_url: str = "https://api.euskadi.eus/culture/events/v1.0/events/upcoming"
    wikidata_url: str = "https://query.wikidata.org/sparql"
    user_agent: str = "KulturGida-student-prototype/0.1"


settings = Settings()
