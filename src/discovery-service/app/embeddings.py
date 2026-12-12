"""Convierte textos en vectores: 384 números que representan su significado.

Se usa multilingual-e5-small, un modelo pequeño que se ejecuta aquí mismo, sin pagar ni enviar datos
fuera. Entiende euskera y castellano, de modo que "kontzertua" y "concierto" quedan cerca.
"""
import os

from fastembed import TextEmbedding
from fastembed.common.model_description import ModelSource, PoolingType

MODEL = "Xenova/multilingual-e5-small"
SIZE = 384
_model: TextEmbedding | None = None


def _load() -> TextEmbedding:
    global _model
    if _model is None:
        TextEmbedding.add_custom_model(
            model=MODEL, dim=SIZE, pooling=PoolingType.MEAN, normalization=True,
            sources=ModelSource(hf=MODEL), model_file="onnx/model_quantized.onnx",
        )
        _model = TextEmbedding(MODEL, cache_dir=os.getenv("EMBEDDING_CACHE"))
    return _model


# El modelo se entrenó distinguiendo con estos prefijos las preguntas de los textos donde buscar.
def embed_query(text: str) -> list[float]:
    return next(iter(_load().embed([f"query: {text}"]))).tolist()


def embed_passages(texts: list[str]) -> list[list[float]]:
    return [v.tolist() for v in _load().embed([f"passage: {t}" for t in texts], batch_size=16)]


if __name__ == "__main__":  # lo ejecuta el Dockerfile para dejar el modelo descargado
    assert len(embed_query("prueba")) == SIZE
