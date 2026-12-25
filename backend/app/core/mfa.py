"""Admin TOTP MFA, encrypted secret storage, recovery codes, and 5-min step-up auth."""

import hashlib
import hmac
import secrets
import time
from datetime import UTC, datetime, timedelta

import pyotp
from cryptography.fernet import Fernet, InvalidToken

from app.core.config import Settings
from app.exceptions import UnauthorizedError

RECOVERY_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


def generate_mfa_encryption_key() -> str:
    """Generate a URL-safe 32-byte Fernet encryption key."""
    return Fernet.generate_key().decode("utf-8")


def _get_fernet(settings: Settings) -> Fernet:
    if not settings.mfa_encryption_key:
        raise RuntimeError("MFA_ENCRYPTION_KEY must be configured.")
    return Fernet(settings.mfa_encryption_key.encode("utf-8"))


def generate_totp_secret() -> str:
    """Generate a random base32 TOTP secret."""
    return pyotp.random_base32()


def encrypt_totp_secret(secret: str, settings: Settings) -> str:
    """Encrypt a TOTP secret at rest using Fernet authenticated encryption."""
    return _get_fernet(settings).encrypt(secret.encode("utf-8")).decode("utf-8")


def decrypt_totp_secret(ciphertext: str, settings: Settings) -> str:
    """Decrypt a stored TOTP secret."""
    try:
        return _get_fernet(settings).decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise UnauthorizedError("Unable to validate MFA credential.", code="MFA_KEY_ERROR") from exc


def build_provisioning_uri(secret: str, *, account_label: str, issuer_name: str) -> str:
    """Build an otpauth:// URI for authenticator apps."""
    return pyotp.TOTP(secret).provisioning_uri(name=account_label, issuer_name=issuer_name)


def verify_totp_code(
    secret: str,
    code: str,
    *,
    last_used_step: int | None = None,
    valid_window: int = 1,
    interval_seconds: int = 30,
    now_timestamp: float | None = None,
) -> tuple[bool, int | None]:
    """Verify a 6-digit TOTP code and enforce single-use per time step."""
    clean = code.strip().replace(" ", "")
    if len(clean) != 6 or not clean.isdigit():
        return False, None

    ts = now_timestamp if now_timestamp is not None else time.time()
    current_step = int(ts // interval_seconds)
    totp = pyotp.TOTP(secret, interval=interval_seconds)

    for offset in range(-valid_window, valid_window + 1):
        candidate_step = current_step + offset
        expected = totp.at(candidate_step * interval_seconds)
        if hmac.compare_digest(expected, clean):
            if last_used_step is not None and candidate_step <= last_used_step:
                return False, None
            return True, candidate_step

    return False, None


def generate_recovery_codes(count: int = 10) -> list[str]:
    """Generate human-readable single-use recovery codes (XXXX-XXXX)."""
    codes: list[str] = []
    for _ in range(count):
        left = "".join(secrets.choice(RECOVERY_ALPHABET) for _ in range(4))
        right = "".join(secrets.choice(RECOVERY_ALPHABET) for _ in range(4))
        codes.append(f"{left}-{right}")
    return codes


def hash_recovery_code(raw_code: str, settings: Settings) -> str:
    """Normalize and HMAC-SHA256 hash a recovery code for secure storage."""
    normalized = raw_code.strip().upper().replace("-", "")
    key = (settings.mfa_encryption_key or settings.secret_key).encode("utf-8")
    return hmac.new(key, normalized.encode("utf-8"), hashlib.sha256).hexdigest()


def consume_recovery_code(
    raw_code: str,
    stored_hashes: list[str],
    settings: Settings,
) -> tuple[bool, list[str]]:
    """Verify a recovery code in constant time and remove it on success."""
    candidate_hash = hash_recovery_code(raw_code, settings)
    matched_idx: int | None = None
    for idx, stored in enumerate(stored_hashes):
        if hmac.compare_digest(stored, candidate_hash):
            matched_idx = idx
    if matched_idx is None:
        return False, stored_hashes
    remaining = [h for idx, h in enumerate(stored_hashes) if idx != matched_idx]
    return True, remaining


def is_step_up_valid(
    step_up_verified_at: datetime | None,
    *,
    window_seconds: int = 300,
    now: datetime | None = None,
) -> bool:
    """Return True when session step-up MFA occurred within the 5-minute window."""
    if step_up_verified_at is None:
        return False
    current = now or datetime.now(UTC)
    return (current - step_up_verified_at) <= timedelta(seconds=window_seconds)
