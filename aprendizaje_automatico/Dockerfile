# Imagen del motor de aprendizaje automático (FastAPI + scikit-learn + OCR).
FROM python:3.11-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN apt-get update && apt-get install -y --no-install-recommends \
      tesseract-ocr tesseract-ocr-spa poppler-utils curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app/aprendizaje_automatico
COPY aprendizaje_automatico/requisitos.txt ./
RUN pip install --no-cache-dir -r requisitos.txt
COPY aprendizaje_automatico/ ./
RUN useradd -m -u 1001 ml && mkdir -p /app/modelos /app/datos && chown -R ml:ml /app
USER ml
ENV DIRECTORIO_MODELOS=/app/modelos DIRECTORIO_DATOS=/app/datos
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
  CMD curl -fsS http://localhost:8000/salud || exit 1
CMD ["uvicorn", "principal:app", "--host", "0.0.0.0", "--port", "8000"]
