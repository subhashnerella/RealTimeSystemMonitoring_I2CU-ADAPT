"""Sign-in routes: every other API route needs the session cookie set here (see main.py)."""
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

from utils import auth

router = APIRouter()


class LoginRequest(BaseModel):
    username: str
    password: str


def _client_address(request: Request) -> str:
    return request.client.host if request.client else "unknown"


@router.post("/auth/login")
def login(body: LoginRequest, request: Request, response: Response):
    address = _client_address(request)
    if auth.too_many_failures(address):
        raise HTTPException(status_code=429, detail="Too many failed sign-ins. Try again in 15 minutes.")

    username = body.username.strip()
    if not auth.check_credentials(username, body.password):
        auth.record_failure(address)
        raise HTTPException(status_code=401, detail="Wrong name or password")

    auth.clear_failures(address)
    response.set_cookie(
        auth.COOKIE_NAME,
        auth.create_session(username),
        max_age=auth.session_seconds(),
        httponly=True,       # not readable by page scripts
        samesite="strict",   # not sent with requests started by other sites
        secure=auth.cookie_secure(),
        path="/",
    )
    return {"username": username}


@router.post("/auth/logout")
def logout(response: Response):
    response.delete_cookie(auth.COOKIE_NAME, path="/")
    return {"status": "signed out"}


@router.get("/auth/me")
def me(request: Request):
    # Reaches here only when signed in (main.py checks the cookie)
    return {"username": request.state.user}
