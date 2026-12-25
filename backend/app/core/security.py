"""Argon2id password hashing, strength validation, HIBP k-anonymity, and history checks."""

import hashlib
import re
import uuid

import httpx
from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import get_logger
from app.exceptions import ServiceUnavailableError, ValidationError
from app.models.identity import PasswordHistory

logger = get_logger(__name__)

# Task A2.1: Argon2id with 64 MB memory cost (65536 KiB), time cost 3, parallelism 4.
ARGON2_MEMORY_COST_KIB = 65536
ARGON2_TIME_COST = 3
ARGON2_PARALLELISM = 4

password_hasher = PasswordHasher(
    time_cost=ARGON2_TIME_COST,
    memory_cost=ARGON2_MEMORY_COST_KIB,
    parallelism=ARGON2_PARALLELISM,
    hash_len=32,
    salt_len=16,
    type=Type.ID,
)

MIN_PASSWORD_LENGTH = 12
MAX_PASSWORD_LENGTH = 128

COMMON_PASSWORDS: frozenset[str] = frozenset(
    {
        "123456789012",
        "password1234",
        "password@123",
        "admin@123456",
        "qwerty123456",
        "welcome@1234",
        "vorksy@12345",
        "india@123456",
        "letmein12345",
        "changeme1234",
        "iloveyou1234",
        "abc123456789",
    }
)


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using Argon2id (64 MB, time=3, parallelism=4)."""
    return password_hasher.hash(plain_password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plaintext password against an Argon2id hash."""
    try:
        return password_hasher.verify(hashed_password, plain_password)
    except (VerifyMismatchError, InvalidHashError, VerificationError):
        return False


def validate_password_strength(
    password: str,
    *,
    confirm_password: str | None = None,
) -> None:
    """Enforce length, complexity, confirmation match, and common-password rejection."""
    if confirm_password is not None and password != confirm_password:
        raise ValidationError("Password and confirmation do not match.", code="PASSWORD_MISMATCH")

    if len(password) < MIN_PASSWORD_LENGTH or len(password) > MAX_PASSWORD_LENGTH:
        raise ValidationError(
            f"Password must be between {MIN_PASSWORD_LENGTH} and {MAX_PASSWORD_LENGTH} characters.",
            code="PASSWORD_LENGTH_INVALID",
        )

    normalized = password.strip().lower()
    if normalized in COMMON_PASSWORDS:
        raise ValidationError(
            "This password is too common. Choose a stronger password.",
            code="PASSWORD_TOO_COMMON",
        )

    checks = (
        (r"[A-Z]", "one uppercase letter"),
        (r"[a-z]", "one lowercase letter"),
        (r"\d", "one digit"),
        (r"[^A-Za-z0-9]", "one special character"),
    )
    missing = [label for pattern, label in checks if not re.search(pattern, password)]
    if missing:
        raise ValidationError(
            f"Password must contain at least {', '.join(missing)}.",
            code="PASSWORD_COMPLEXITY_FAILED",
        )


async def check_password_breached(
    password: str,
    *,
    fail_open: bool = True,
    timeout_seconds: float = 3.0,
    http_client: httpx.AsyncClient | None = None,
) -> bool:
    """Check password against Have I Been Pwned k-anonymity range API (5-char SHA-1 prefix)."""
    # HIBP k-anonymity protocol requires SHA-1 prefix; full password or full hash never leaves host.
    sha1_hex = hashlib.sha1(password.encode("utf-8"), usedforsecurity=False).hexdigest().upper()
    prefix, suffix = sha1_hex[:5], sha1_hex[5:]

    async def _query(client: httpx.AsyncClient) -> httpx.Response:
        return await client.get(
            f"https://api.pwnedpasswords.com/range/{prefix}",
            headers={"Add-Padding": "true"},
            timeout=timeout_seconds,
        )

    try:
        if http_client is not None:
            response = await _query(http_client)
        else:
            async with httpx.AsyncClient() as owned_client:
                response = await _query(owned_client)
        response.raise_for_status()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning(
            "hibp_lookup_failed",
            fail_open=fail_open,
            error_type=type(exc).__name__,
        )
        if not fail_open:
            raise ServiceUnavailableError(
                "Password breach verification service is temporarily unavailable.",
                code="HIBP_UNAVAILABLE",
            ) from exc
        return False

    for line in response.text.splitlines():
        parts = line.split(":", maxsplit=1)
        if len(parts) == 2 and parts[0].strip().upper() == suffix:
            try:
                if int(parts[1].strip()) > 0:
                    return True
            except ValueError:
                continue
    return False


async def validate_password_history(
    session: AsyncSession,
    user_id: uuid.UUID,
    new_password: str,
    *,
    depth: int = 5,
) -> None:
    """Prevent reuse of the previous N password hashes for a user."""
    stmt = (
        select(PasswordHistory.password_hash)
        .where(PasswordHistory.user_id == user_id)
        .order_by(PasswordHistory.created_at.desc())
        .limit(depth)
    )
    rows = (await session.execute(stmt)).scalars().all()
    for old_hash in rows:
        if verify_password(new_password, old_hash):
            raise ValidationError(
                f"Cannot reuse any of your previous {depth} passwords.",
                code="PASSWORD_REUSED",
            )
