"""Configuración: se lee de variables de entorno, nunca se escribe en el código."""
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    mongo_url: str = "mongodb://localhost:27017"
    mongo_db: str = "kulturgida_discovery"  # separada de la del catálogo: cada servicio, sus datos
    qdrant_url: str = "http://localhost:6333"
    catalogue_url: str = "http://localhost:8001"
    users_url: str = "http://localhost:3000"
    open_meteo_url: str = "https://api.open-meteo.com/v1/forecast"

    # Cualquier proveedor que hable el "idioma" de la API de OpenAI sirve; por defecto, Gemini.
    # Cada modelo tiene su propia cuota gratuita (15 peticiones por minuto el primero).
    llm_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai/"
    llm_api_key: str = ""
    llm_models: str = "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3-flash-preview"


settings = Settings()
