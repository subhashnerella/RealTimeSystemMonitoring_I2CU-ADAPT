"""
Dashboard sign-in.

Accounts are set in .env, as name=password-hash pairs separated by commas:
    DASHBOARD_USERS=alice=pbkdf2_sha256:600000:...,bob=pbkdf2_sha256:600000:...
Make an entry (asks for the password; the password itself is never stored):
    python -m utils.auth add-user alice

After signing in, the browser holds a session cookie signed with SESSION_SECRET (make one with
python -m utils.auth new-secret). Without SESSION_SECRET a random one is used, and everyone has to
sign in again whenever the dashboard restarts.

    SESSION_HOURS   how long a sign-in lasts (default 12)
    COOKIE_SECURE   true when the dashboard is served over HTTPS (set automatically with SSL_CERTFILE)
"""
import base64
import hashlib
import hmac
import json
import os
import secrets
import sys
import threading
import time
from typing import Dict, Optional

COOKIE_NAME = "rtsm_session"
_ALGORITHM = "pbkdf2_sha256"
_ITERATIONS = 600_000

# Sign-in attempts: after this many failures from one address, wait until the window has passed
_MAX_FAILURES = 10
_FAILURE_WINDOW_SECONDS = 15 * 60
_failures: Dict[str, list] = {}
_failures_lock = threading.Lock()

_fallback_secret = secrets.token_bytes(32)


def _b64(data: bytes) -> str:
    # URL-safe and without "=" or "$", so it survives .env files and Docker Compose
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


# ---- passwords ----

def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, _ITERATIONS)
    return f"{_ALGORITHM}:{_ITERATIONS}:{_b64(salt)}:{_b64(digest)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algorithm, iterations, salt, digest = stored.split(":")
        if algorithm != _ALGORITHM:
            return False
        candidate = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), _unb64(salt), int(iterations))
        return hmac.compare_digest(candidate, _unb64(digest))
    except (ValueError, TypeError):
        return False


def configured_users() -> Dict[str, str]:
    users = {}
    for entry in os.getenv("DASHBOARD_USERS", "").split(","):
        name, sep, stored = entry.strip().partition("=")
        if sep and name.strip() and stored.strip():
            users[name.strip()] = stored.strip()
    return users


# Spends the same time on unknown names as on wrong passwords, so names cannot be guessed by timing
_DUMMY_HASH = hash_password(secrets.token_urlsafe(16))


def check_credentials(username: str, password: str) -> bool:
    stored = configured_users().get(username)
    ok = verify_password(password, stored or _DUMMY_HASH)
    return ok and stored is not None


# ---- sign-in attempts ----

def too_many_failures(address: str) -> bool:
    now = time.time()
    with _failures_lock:
        recent = [t for t in _failures.get(address, []) if now - t < _FAILURE_WINDOW_SECONDS]
        _failures[address] = recent
        return len(recent) >= _MAX_FAILURES


def record_failure(address: str) -> None:
    with _failures_lock:
        _failures.setdefault(address, []).append(time.time())


def clear_failures(address: str) -> None:
    with _failures_lock:
        _failures.pop(address, None)


# ---- sessions ----

def _secret() -> bytes:
    configured = os.getenv("SESSION_SECRET", "").strip()
    return configured.encode("utf-8") if configured else _fallback_secret


def session_seconds() -> int:
    try:
        return int(float(os.getenv("SESSION_HOURS", "12")) * 3600)
    except ValueError:
        return 12 * 3600


def cookie_secure() -> bool:
    if os.getenv("SSL_CERTFILE", "").strip():
        return True
    return os.getenv("COOKIE_SECURE", "").strip().lower() in ("1", "true", "yes", "on")


def create_session(username: str) -> str:
    payload = _b64(json.dumps({"u": username, "exp": int(time.time()) + session_seconds()}).encode("utf-8"))
    signature = _b64(hmac.new(_secret(), payload.encode("ascii"), hashlib.sha256).digest())
    return f"{payload}.{signature}"


def user_from_session(token: Optional[str]) -> Optional[str]:
    """The signed-in user, or None if the session is missing, forged, expired or the account was
    removed from DASHBOARD_USERS."""
    if not token or "." not in token:
        return None
    payload, _, signature = token.partition(".")
    expected = _b64(hmac.new(_secret(), payload.encode("ascii"), hashlib.sha256).digest())
    if not hmac.compare_digest(signature, expected):
        return None
    try:
        data = json.loads(_unb64(payload))
    except (ValueError, TypeError):
        return None
    username = data.get("u")
    if not username or int(data.get("exp", 0)) < time.time():
        return None
    return username if username in configured_users() else None


def warn_if_unconfigured() -> None:
    if not configured_users():
        print("[Auth] Warning: DASHBOARD_USERS is empty, so nobody can sign in. "
              "Add an account with: python -m utils.auth add-user <name>")
    if not os.getenv("SESSION_SECRET", "").strip():
        print("[Auth] Warning: SESSION_SECRET is not set; everyone must sign in again after a restart. "
              "Make one with: python -m utils.auth new-secret")


if __name__ == "__main__":
    import getpass
    if len(sys.argv) >= 3 and sys.argv[1] == "add-user":
        name = sys.argv[2].strip()
        if not name or any(ch in name for ch in ",="):
            sys.exit("The name cannot be empty or contain ',' or '='")
        first = getpass.getpass(f"Password for {name}: ")
        if len(first) < 12:
            sys.exit("Use at least 12 characters")
        if getpass.getpass("Again: ") != first:
            sys.exit("The passwords differ")
        print("\nAdd this to DASHBOARD_USERS in .env (comma-separated with other accounts):\n")
        print(f"{name}={hash_password(first)}")
    elif len(sys.argv) >= 2 and sys.argv[1] == "new-secret":
        print(secrets.token_urlsafe(48))
    else:
        print("Usage: python -m utils.auth add-user <name> | new-secret")
