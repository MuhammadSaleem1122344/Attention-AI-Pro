# AttentionAI Pro — one container: FastAPI backend + built Next.js web app.
# Works on Hugging Face Spaces (Docker), Render, Railway, Fly.io, or any Docker host.

# ---------- 1. Build the web app ----------
FROM node:20-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
# Absolute site URL for WhatsApp / social link previews (Open Graph).
ARG NEXT_PUBLIC_SITE_URL=https://attention-ai-pro.onrender.com
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
RUN npm run build            # outputs static files to /web/out

# ---------- 2. Python backend ----------
FROM python:3.12-slim

# System libraries needed by OpenCV / MediaPipe
RUN apt-get update && apt-get install -y --no-install-recommends \
        libgl1 libglib2.0-0 libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# Hugging Face Spaces runs containers as user 1000
RUN useradd -m -u 1000 app
ENV HOME=/home/app \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    TF_CPP_MIN_LOG_LEVEL=2 \
    YOLO_CONFIG_DIR=/home/app/.config/Ultralytics \
    # The hosting platform provides HTTPS, so the built-in HTTPS listener is not needed.
    HTTPS=0 \
    HOST=0.0.0.0 \
    PORT=7860

WORKDIR /app
# requirements.txt = full (YOLOv8 + TensorFlow); requirements-lite.txt = small servers.
ARG REQUIREMENTS=requirements.txt
COPY requirements.txt requirements-lite.txt ./
RUN pip install --upgrade pip && pip install -r $REQUIREMENTS

COPY --chown=app:app . .
COPY --from=web --chown=app:app /web/out ./web/out
# Download the MediaPipe face model at build time so the first request is fast.
RUN python -c "from modules.face_analyzer import ensure_landmarker_model; ensure_landmarker_model()" \
    && mkdir -p reports && chown -R app:app /app

USER app
EXPOSE 7860
CMD ["python", "server.py"]
