# Routes package
from .monitoring import router as monitoring_router
from .commands import router as commands_router
from .auth import router as auth_router

__all__ = ["monitoring_router", "commands_router", "auth_router"]

