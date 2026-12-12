FROM python:3.13-slim
WORKDIR /service
# Las dependencias se copian antes que el código: si solo cambia el código,
# Docker reutiliza esta capa y la imagen se construye en segundos.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN useradd --create-home appuser
USER appuser
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
