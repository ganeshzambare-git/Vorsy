"""Firebase Admin SDK ID-token verification for Email, Google, and GitHub sign-in."""

import base64
import json
from dataclasses import dataclass
from typing import Any, Protocol

import firebase_admin
from firebase_admin import auth as fb_auth
from firebase_admin import credentials as fb_credentials
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from app.core.config import Settings
from app.core.logging import get_logger
from app.exceptions import ServiceUnavailableError, UnauthorizedError

logger = get_logger(__name__)

_PROVIDER_MAP: dict[str, str] = {
    "google.com": "google",
    "github.com": "github",
    "password": "firebase_email",  # nosec B105 - Firebase sign_in_provider identifier mapping
}


@dataclass(frozen=True, slots=True)
class FirebaseVerifiedIdentity:
    """Normalized claims extracted from a server-verified Firebase ID token."""

    uid: str
    email: str
    email_verified: bool
    name: str | None
    provider: str
    auth_time: int | None = None


class FirebaseTokenVerifier(Protocol):
    """Protocol permitting clean dependency injection / test doubles."""

    def verify_id_token(self, *, id_token: str, settings: Settings) -> FirebaseVerifiedIdentity:
        """Verify Firebase ID token and return normalized identity claims."""
        ...


def _has_service_account(settings: Settings) -> bool:
    return bool(
        (settings.firebase_service_account_json or "").strip()
        or (settings.firebase_credentials_path or "").strip()
    )


def _load_firebase_app(settings: Settings) -> firebase_admin.App:
    """Initialize or reuse the named Firebase Admin app cleanly from configured secrets."""
    project_id = settings.firebase_project_id.strip()
    app_name = f"vorksy-{project_id or 'default'}"
    try:
        return firebase_admin.get_app(app_name)
    except ValueError:
        pass

    cred: fb_credentials.Base | None = None
    if settings.firebase_service_account_json:
        raw_val = settings.firebase_service_account_json.strip()
        try:
            if raw_val.startswith("{"):
                parsed = json.loads(raw_val)
            else:
                decoded = base64.b64decode(raw_val).decode("utf-8")
                parsed = json.loads(decoded)
            cred = fb_credentials.Certificate(parsed)
        except Exception as exc:
            logger.error("firebase_service_account_json_invalid")
            raise ServiceUnavailableError(
                "Invalid Firebase service account configuration.",
                code="FIREBASE_CONFIG_INVALID",
            ) from exc
    elif settings.firebase_credentials_path:
        try:
            cred = fb_credentials.Certificate(settings.firebase_credentials_path.strip())
        except Exception as exc:
            logger.error("firebase_credentials_path_invalid")
            raise ServiceUnavailableError(
                "Unable to load Firebase service account credentials file.",
                code="FIREBASE_CONFIG_INVALID",
            ) from exc

    if cred is None and not project_id:
        raise ServiceUnavailableError(
            "Firebase Authentication is not configured on this server.",
            code="FIREBASE_NOT_CONFIGURED",
        )

    options: dict[str, Any] = {"projectId": project_id} if project_id else {}
    return firebase_admin.initialize_app(cred, options=options, name=app_name)


_GOOGLE_REQUEST = google_requests.Request()


class FirebaseAdminVerifier:
    """Production Firebase Admin SDK verifier checking signatures, audience, and revocation."""

    def verify_id_token(self, *, id_token: str, settings: Settings) -> FirebaseVerifiedIdentity:
        """Verify JWT signature, expiration, audience, and revocation state against Firebase."""
        project_id = settings.firebase_project_id.strip()
        try:
            if _has_service_account(settings):
                app = _load_firebase_app(settings)
                claims = fb_auth.verify_id_token(id_token, app=app, check_revoked=True)
            else:
                if not project_id:
                    raise ServiceUnavailableError(
                        "Firebase Authentication is not configured on this server.",
                        code="FIREBASE_NOT_CONFIGURED",
                    )
                claims = google_id_token.verify_firebase_token(  # type: ignore[no-untyped-call]
                    id_token, _GOOGLE_REQUEST, audience=project_id
                )
        except ServiceUnavailableError:
            raise
        except fb_auth.RevokedIdTokenError as exc:
            raise UnauthorizedError(
                "Firebase session has been revoked. Please sign in again.",
                code="FIREBASE_TOKEN_REVOKED",
            ) from exc
        except fb_auth.ExpiredIdTokenError as exc:
            raise UnauthorizedError(
                "Firebase authentication token has expired. Please sign in again.",
                code="FIREBASE_TOKEN_EXPIRED",
            ) from exc
        except Exception as exc:
            logger.warning("firebase_token_verification_failed", error_type=type(exc).__name__)
            raise UnauthorizedError(
                "Invalid Firebase authentication token.",
                code="INVALID_FIREBASE_TOKEN",
            ) from exc

        uid = str(claims.get("uid") or claims.get("sub") or "").strip()
        email = str(claims.get("email") or "").strip().lower()
        if not uid or not email:
            raise UnauthorizedError(
                "Firebase account must provide a valid email address.",
                code="FIREBASE_EMAIL_MISSING",
            )

        expected_proj = settings.firebase_project_id.strip()
        if expected_proj and str(claims.get("aud") or "") != expected_proj:
            raise UnauthorizedError(
                "Firebase token audience mismatch.",
                code="FIREBASE_AUDIENCE_MISMATCH",
            )

        fb_meta = claims.get("firebase")
        raw_provider = (
            str(fb_meta.get("sign_in_provider") or "") if isinstance(fb_meta, dict) else ""
        )
        mapped_provider = _PROVIDER_MAP.get(raw_provider)
        if mapped_provider is None:
            raise UnauthorizedError(
                "Unsupported Firebase sign-in provider.",
                code="UNSUPPORTED_AUTH_PROVIDER",
            )

        return FirebaseVerifiedIdentity(
            uid=uid,
            email=email,
            email_verified=bool(claims.get("email_verified", False)),
            name=str(claims["name"]).strip() if claims.get("name") else None,
            provider=mapped_provider,
            auth_time=int(claims["auth_time"]) if claims.get("auth_time") is not None else None,
        )
