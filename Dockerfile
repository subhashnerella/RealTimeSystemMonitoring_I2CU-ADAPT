# One image for the whole dashboard: the React frontend is built first, then served
# by the FastAPI backend together with the API (under /api).
# Build from the repository root:  docker compose build   (or: docker build -t rtsm-image .)

# ---- 1. Build the frontend ----
FROM node:20-alpine AS frontend
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---- 2. Backend, serving the built frontend ----
FROM python:3.10
WORKDIR /app

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ .
COPY --from=frontend /frontend/dist ./static
ENV FRONTEND_DIST=/app/static

EXPOSE 80
# HTTPS when SSL_CERTFILE and SSL_KEYFILE are set (see .env.example), plain HTTP otherwise
CMD ["sh", "-c", "exec uvicorn main:app --host 0.0.0.0 --port 80 ${SSL_CERTFILE:+--ssl-certfile \"$SSL_CERTFILE\" --ssl-keyfile \"$SSL_KEYFILE\"}"]
