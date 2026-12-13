"""Llamada al modelo de lenguaje, con modelos de reserva por si el principal no responde."""
import logging
import time

import openai

from .config import settings

log = logging.getLogger(__name__)
client = openai.AsyncOpenAI(
    base_url=settings.llm_base_url, api_key=settings.llm_api_key or "sin-clave", timeout=10, max_retries=0)

PAUSE = 45  # segundos que se deja descansar a un modelo que acaba de fallar
_paused_until: dict[str, float] = {}


class LLMUnavailable(Exception):
    pass


async def complete(messages: list[dict], tools: list[dict] | None, tool_choice: str = "auto"):
    if not settings.llm_api_key:
        raise LLMUnavailable("Falta LLM_API_KEY")
    models = [m.strip() for m in settings.llm_models.split(",")]
    # Primero los que funcionan; los que han fallado hace poco, solo como último recurso.
    models.sort(key=lambda m: _paused_until.get(m, 0) > time.monotonic())
    options = {"tools": tools, "tool_choice": tool_choice} if tools else {}
    for model in models:
        try:
            response = await client.chat.completions.create(
                model=model, messages=messages, **options)
            if response.choices:
                return response.choices[0].message
            log.warning("%s ha respondido vacío", model)
        # Saturado, sin cuota gratuita, tarda demasiado o retirado: se prueba con el siguiente.
        except (openai.RateLimitError, openai.InternalServerError, openai.NotFoundError,
                openai.APIConnectionError) as error:
            _paused_until[model] = time.monotonic() + PAUSE
            log.warning("%s no disponible (%s)", model, type(error).__name__)
        except openai.APIStatusError as error:
            log.error("%s ha rechazado la petición: %s %s", model, error.status_code, error.message[:300])
    raise LLMUnavailable("Ningún modelo disponible")
