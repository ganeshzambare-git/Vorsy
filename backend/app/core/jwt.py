"""RS256 JWT access-token signing/verification and opaque refresh-token primitives."""

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from app.core.config import Settings
from app.exceptions import UnauthorizedError

ALLOWED_JWT_ALGORITHM = "RS256"


def generate_rsa_keypair(key_size: int = 2048) -> tuple[str, str]:
    """Generate an RSA private/public PEM keypair (used for tests and local setup)."""
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=key_size)
    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")
    public_pem = (
        private_key.public_key()
        .public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        .decode("utf-8")
    )
    return private_pem, public_pem


def create_access_token(
    *,
    user_id: uuid.UUID | str,
    role: str,
    session_id: uuid.UUID | str,
    settings: Settings,
    mfa_verified: bool = False,
    worker_specialization: str | None = None,
    expires_minutes: int | None = None,
) -> str:
    """Issue a short-lived RS256 access token without unnecessary PII claims."""
    private_pem = settings.get_private_key_pem()
    if not private_pem:
        raise RuntimeError("JWT_PRIVATE_KEY_PEM must be configured for RS256 signing.")

    now = datetime.now(UTC)
    ttl = expires_minutes if expires_minutes is not None else settings.access_token_expire_minutes
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "sid": str(session_id),
        "role": role,
        "spec": worker_specialization,
        "mfa": mfa_verified,
        "type": "access",
        "jti": str(uuid.uuid4()),
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=ttl)).timestamp()),
    }
    return jwt.encode(
        payload,
        private_pem,
        algorithm=ALLOWED_JWT_ALGORITHM,
        headers={"kid": settings.jwt_active_kid},
    )


def decode_access_token(token: str, settings: Settings) -> dict[str, Any]:
    """Strictly verify an RS256 access token against rotated public keys and claims."""
    try:
        header = jwt.get_unverified_header(token)
    except jwt.InvalidTokenError as exc:
        raise UnauthorizedError("Invalid authentication token.", code="INVALID_TOKEN") from exc

    if header.get("alg") != ALLOWED_JWT_ALGORITHM:
        raise UnauthorizedError("Unsupported token algorithm.", code="INVALID_TOKEN_ALGORITHM")

    public_keys = settings.get_public_keys_by_kid()
    kid = header.get("kid")
    public_pem = public_keys.get(str(kid)) if kid else None
    if not public_pem:
        raise UnauthorizedError("Unknown signing key.", code="UNKNOWN_KEY_ID")

    try:
        payload = jwt.decode(
            token,
            public_pem,
            algorithms=[ALLOWED_JWT_ALGORITHM],
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
            options={
                "require": ["exp", "iat", "iss", "aud", "sub", "jti", "type", "sid"],
                "verify_exp": True,
                "verify_iat": True,
                "verify_iss": True,
                "verify_aud": True,
            },
        )
    except jwt.ExpiredSignatureError as exc:
        raise UnauthorizedError("Access token expired.", code="TOKEN_EXPIRED") from exc
    except jwt.InvalidTokenError as exc:
        raise UnauthorizedError("Invalid authentication token.", code="INVALID_TOKEN") from exc

    if payload.get("type") != "access":
        raise UnauthorizedError("Invalid token type.", code="INVALID_TOKEN_TYPE")

    return dict(payload)


def generate_refresh_token() -> str:
    """Generate a cryptographically random 256-bit opaque refresh token."""
    return secrets.token_urlsafe(32)


def hash_refresh_token(raw_token: str) -> str:
    """Compute a deterministic SHA-256 hex digest for refresh-token lookup and storage."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
