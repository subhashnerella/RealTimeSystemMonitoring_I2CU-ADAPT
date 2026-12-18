#!/bin/bash
# Rebuild and restart the dashboard (page + API in one container) on the BME server.
# Replaces backend/rebuild_backend.sh and frontend/rebuild_frontend.sh. Does not touch RabbitMQ.
set -e
cd "$(dirname "$0")"

if [ ! -f .env ]; then
    echo "Missing .env: copy .env.example to .env and fill it in (or start from backend/.env)."
    exit 1
fi

# Build first: the running dashboard stays up meanwhile
echo "Building the dashboard..."
docker compose build app

if ! grep -qE '^DASHBOARD_USERS=.+' .env; then
    echo
    echo "DASHBOARD_USERS in .env is empty, so nobody could sign in. Nothing was changed."
    echo "Make an account (asks for its password) and add the line it prints to .env:"
    echo "    docker compose run --rm --no-deps app python -m utils.auth add-user <name>"
    echo "and a session secret for SESSION_SECRET:"
    echo "    docker compose run --rm --no-deps app python -m utils.auth new-secret"
    echo "Then run ./deploy.sh again."
    exit 1
fi

# The old two-container setup: the frontend container held port 5401
for old in rtsm-frontend-container; do
    if docker ps -a --format '{{.Names}}' | grep -qx "$old"; then
        echo "Removing the old container $old..."
        docker rm -f "$old"
    fi
done

# rtsm-container is re-created by Compose (it was the API-only container before)
if docker ps -a --format '{{.Names}}' | grep -qx rtsm-container; then
    echo "Removing the existing rtsm-container so Compose can re-create it..."
    docker rm -f rtsm-container
fi

echo "Starting the dashboard..."
docker compose up -d app

port=$(grep -E '^DASHBOARD_PORT=' .env | cut -d= -f2)
scheme=http
if grep -qE '^SSL_CERTFILE=.+' .env; then scheme=https; fi
echo "Done. Dashboard: $scheme://$(hostname -f):${port:-5401}/   API docs (after signing in): /api/docs"
