"""
Hiding secrets in the cart settings the dashboard shows.

Carts from v1.5.0 remove them before uploading; older carts uploaded their GPG, RabbitMQ and camera
passwords and their MongoDB login, so the dashboard removes them too. Same rules as redact_secrets in
backend/utils/mongodb.py of the RealTimeSystem_I2CU-ADAPT cart repository.
"""
import re
from typing import Any

_SECRET_KEY_PARTS = ("password", "passphrase", "secret", "token", "_key", "api_key")
_URL_LOGIN = re.compile(r"(://)[^/@\s]+@")


def redact_secrets(value: Any, key: str = "") -> Any:
    """A copy with every password, key and secret replaced by ***, and the user:password part of
    URLs (MongoDB connection string, camera RTSP URL) removed."""
    if isinstance(value, dict):
        return {k: redact_secrets(v, str(k)) for k, v in value.items()}
    if isinstance(value, list):
        return [redact_secrets(v, key) for v in value]
    lowered = key.lower()
    if value not in (None, "") and any(part in lowered for part in _SECRET_KEY_PARTS):
        return "***"
    if isinstance(value, str):
        return _URL_LOGIN.sub(r"\1***@", value)
    return value
