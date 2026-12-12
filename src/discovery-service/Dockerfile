FROM python:3.13-slim
WORKDIR /service
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
RUN useradd --create-home appuser && install -d -o appuser /models
USER appuser
# El modelo que convierte textos en vectores (118 MB) se descarga al construir la imagen:
# así el servicio arranca rápido y no depende de internet para buscar.
ENV EMBEDDING_CACHE=/models
COPY app/embeddings.py app/embeddings.py
RUN python -m app.embeddings
COPY . .
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
