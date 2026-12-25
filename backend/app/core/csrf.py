"""Double-submit CSRF protection and Secure/HttpOnly/SameSite cookie helpers."""

import hmac
import secrets
from urllib.parse import urlparse

from fastapi import Request, Response

from app.core.config import Settings
from app.exceptions import ForbiddenError

REFRESH_COOKIE_NAME = "vorksy_refresh_token"
CSRF_COOKIE_NAME = "vorksy_csrf_token"
SESSION_HINT_COOKIE_NAME = "vorksy_session"
ROLE_HINT_COOKIE_NAME = "vorksy_role"
CSRF_HEADER_NAME = "X-CSRF-Token"


def generate_csrf_token() -> str:
    """Generate an unpredictable double-submit CSRF token."""
    return secrets.token_urlsafe(32)


def validate_origin_and_csrf(request: Request, settings: Settings) -> None:
    """Enforce origin check and double-submit CSRF header/cookie match."""
    origin = request.headers.get("Origin")
    if origin:
        allowed_origins = {
            urlparse(item).scheme + "://" + urlparse(item).netloc
            for item in [*settings.cors_origins, settings.frontend_origin]
            if urlparse(item).netloc
        }
        if origin not in allowed_origins:
            raise ForbiddenError("Invalid request origin.", code="CSRF_ORIGIN_MISMATCH")

    cookie_token = request.cookies.get(CSRF_COOKIE_NAME)
    header_token = request.headers.get(CSRF_HEADER_NAME)
    if (
        not cookie_token
        or not header_token
        or not hmac.compare_digest(cookie_token, header_token)
    ):
        raise ForbiddenError("Missing or invalid CSRF token.", code="CSRF_VALIDATION_FAILED")


def set_auth_cookies(
    response: Response,
    *,
    refresh_token: str,
    csrf_token: str,
    role: str,
    settings: Settings,
) -> None:
    """Set HttpOnly refresh token cookie, CSRF cookie, and non-sensitive UX routing hints."""
    secure = settings.effective_cookie_secure
    max_age_seconds = settings.refresh_token_expire_days * 86400

    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        max_age=max_age_seconds,
        httponly=True,
        secure=secure,
        samesite=settings.cookie_samesite,
        domain=settings.cookie_domain,
        path=f"{settings.api_v1_prefix}/auth",
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        max_age=max_age_seconds,
        httponly=False,
        secure=secure,
        samesite=settings.cookie_samesite,
        domain=settings.cookie_domain,
        path="/",
    )
    response.set_cookie(
        key=SESSION_HINT_COOKIE_NAME,
        value="1",
        max_age=max_age_seconds,
        httponly=False,
        secure=secure,
        samesite=settings.cookie_samesite,
        domain=settings.cookie_domain,
        path="/",
    )
    response.set_cookie(
        key=ROLE_HINT_COOKIE_NAME,
        value=role,
        max_age=max_age_seconds,
        httponly=False,
        secure=secure,
        samesite=settings.cookie_samesite,
        domain=settings.cookie_domain,
        path="/",
    )


def clear_auth_cookies(response: Response, settings: Settings) -> None:
    """Expire all authentication, CSRF, and routing hint cookies."""
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        domain=settings.cookie_domain,
        path=f"{settings.api_v1_prefix}/auth",
    )
    for cookie_name in (CSRF_COOKIE_NAME, SESSION_HINT_COOKIE_NAME, ROLE_HINT_COOKIE_NAME):
        response.delete_cookie(
            key=cookie_name,
            domain=settings.cookie_domain,
            path="/",
        )
