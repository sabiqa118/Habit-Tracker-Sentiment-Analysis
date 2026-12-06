FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HF_HOME=/models

WORKDIR /app

COPY requirements.txt .
# CPU-only torch keeps the image ~1 GB instead of ~5 GB with CUDA
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt

COPY . .

ARG PRELOAD_MODELS=1
RUN if [ "$PRELOAD_MODELS" = "1" ]; then python scripts/download_models.py; fi
# With the models baked in, forbid any download at runtime (no surprise code or weights)
ENV HF_HUB_OFFLINE=${PRELOAD_MODELS}
# Let a non-root container user read and lock the model cache too
RUN mkdir -p /models && chmod -R a+rwX /models

EXPOSE 8000
# Cloud Run passes the port in $PORT; locally and in Docker Compose it's 8000
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
