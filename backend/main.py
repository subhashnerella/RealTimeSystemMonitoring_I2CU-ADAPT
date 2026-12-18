"""
Monitoring Backend API
A read-only FastAPI service that provides monitoring data from MongoDB.
Only reads from the system_monitoring collection.
"""
import os
import sys
from urllib.parse import urlsplit

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import Headers
from starlette.requests import cookie_parser
import uvicorn

from config import get_mongodb_config, load_config
from routes import monitoring_router, commands_router, auth_router
from utils import auth
from routes.commands import start_preview_consumer
from utils.start_all_carts_preview_consumer import start_all_carts_preview_consumer

# Initialize FastAPI app
app = FastAPI(
    title="I2CU-ADAPT Monitoring API",
    description="Read-only API for monitoring multiple carts from MongoDB",
    version="1.0.0",
    # The API lives under /api so it does not clash with the dashboard's page addresses
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)

# No CORS middleware: the dashboard is served by this app, so the browser only ever calls the API
# from the same origin, and other websites cannot call it.

# Include routers. Every API path starts with /api: the dashboard's own pages
# (/carts, /cart/CART2, ...) use the same addresses as the API did.
API_PREFIX = "/api"
app.include_router(auth_router, prefix=API_PREFIX, tags=["auth"])
app.include_router(monitoring_router, prefix=API_PREFIX, tags=["monitoring"])
app.include_router(commands_router, prefix=API_PREFIX, tags=["commands"])

# API paths usable without signing in
PUBLIC_API_PATHS = {f"{API_PREFIX}/auth/login", f"{API_PREFIX}/health"}


class RequireSignIn:
    """Every /api request, including the API docs and the camera previews, needs a valid session
    cookie (routes/auth.py), except the paths in PUBLIC_API_PATHS. Requests that change something
    must also come from this site. Plain ASGI rather than @app.middleware, which would keep the
    preview stream from noticing a closed tab."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            path = scope["path"]
            if (path == API_PREFIX or path.startswith(API_PREFIX + "/")) and path not in PUBLIC_API_PATHS:
                headers = Headers(scope=scope)
                if scope["method"] not in ("GET", "HEAD") and not _same_origin(headers):
                    await JSONResponse({"detail": "Cross-site request refused"}, status_code=403)(scope, receive, send)
                    return
                token = cookie_parser(headers.get("cookie", "")).get(auth.COOKIE_NAME)
                user = auth.user_from_session(token)
                if user is None:
                    await JSONResponse({"detail": "Not signed in"}, status_code=401)(scope, receive, send)
                    return
                scope.setdefault("state", {})["user"] = user
        await self.app(scope, receive, send)


def _same_origin(headers: Headers) -> bool:
    """False if the browser says the request came from another site (Origin header)."""
    origin = headers.get("origin")
    if not origin:
        return True  # not sent by every client; the SameSite=Strict cookie still applies
    return urlsplit(origin).netloc.lower() == headers.get("host", "").lower()


app.add_middleware(RequireSignIn)


@app.on_event("startup")
async def startup_event():
    """Initialize application on startup"""
    # Load configuration
    load_config()
    auth.warn_if_unconfigured()

    print("=" * 60)
    print("I2CU-ADAPT Monitoring Backend")
    print("=" * 60)
    print("Starting preview consumer...")
    start_all_carts_preview_consumer()


@app.get(API_PREFIX)
async def root():
    """Root endpoint"""
    return {
        "message": "I2CU-ADAPT Monitoring API",
        "version": "1.0.0",
        "description": "Read-only monitoring service for multiple carts"
    }


@app.get(f"{API_PREFIX}/health")
async def health_check():
    """Health check endpoint"""
    try:
        from utils.mongodb import connect_mongodb, get_database
        config = get_mongodb_config()
        
        if not config.get("enabled", False):
            return {
                "status": "warning",
                "message": "MongoDB is not enabled in configuration"
            }
        
        if connect_mongodb():
            db = get_database()
            if db is not None:
                # Test query - ping the database
                db.command('ping')
                # Public (no sign-in needed), so no database details
                return {
                    "status": "healthy",
                    "mongodb": "connected",
                }
        
        return {
            "status": "unhealthy",
            "mongodb": "disconnected"
        }
    except Exception as e:
        print(f"[Health] {e}")
        return {
            "status": "error",
            "message": "MongoDB check failed (details in the server log)"
        }


# The built dashboard (frontend/dist), served by this app so one container runs both.
# Set in the Docker image; when running the API on its own the folder is absent and
# only the API is served.
FRONTEND_DIST = os.getenv(
    "FRONTEND_DIST",
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "frontend", "dist"),
)
_frontend_index = os.path.join(FRONTEND_DIST, "index.html")

if os.path.isfile(_frontend_index):
    _assets_dir = os.path.join(FRONTEND_DIST, "assets")
    if os.path.isdir(_assets_dir):
        app.mount("/assets", StaticFiles(directory=_assets_dir), name="assets")

    _dist_root = os.path.realpath(FRONTEND_DIST)

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_dashboard(full_path: str):
        """Serve the dashboard: a file from the build if it exists, otherwise index.html
        so that page addresses such as /cart/CART2 load the app when opened directly."""
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not Found")
        candidate = os.path.realpath(os.path.join(_dist_root, full_path))
        if candidate.startswith(_dist_root + os.sep) and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(_frontend_index)
else:
    print(f"[Frontend] No dashboard build at {FRONTEND_DIST}; serving the API only")


if __name__ == "__main__":
    # Load configuration
    load_config()
    
    # Get port from environment or use default
    port = int(os.getenv("MONITOR_PORT", 8001))
    host = os.getenv("MONITOR_HOST", "0.0.0.0")
    
    print("=" * 60)
    print("I2CU-ADAPT Monitoring Backend")
    print("=" * 60)
    print(f"Starting server on {host}:{port}")
    print("=" * 60)
    print("Starting preview consumer...")
    start_all_carts_preview_consumer()
    uvicorn.run(app, host=host, port=port)

