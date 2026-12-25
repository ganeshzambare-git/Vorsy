"""Cryptographic OTP generation, hashing, rate-limited issuance, and single-use verification."""

import hashlib
import hmac
import re
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.rate_limit import RateLimiter
from app.exceptions import RateLimitExceededError, ValidationError
from app.models.identity import OtpVerification

INDIAN_MOBILE_REGEX = re.compile(r"^\+91[6-9]\d{9}$")
GENERAL_E164_REGEX = re.compile(r"^\+[1-9]\d{6,14}$")


def normalize_phone_e164(raw_phone: str) -> str:
    """Validate and normalize mobile numbers (supporting +91 Indian and E.164 international)."""
    cleaned = re.sub(r"[\s\-()]", "", raw_phone.strip())
    if re.fullmatch(r"[6-9]\d{9}", cleaned):
        cleaned = f"+91{cleaned}"

    if cleaned.startswith("+91"):
        if not INDIAN_MOBILE_REGEX.match(cleaned):
            raise ValidationError(
                "Enter a valid 10-digit Indian mobile number (+91).",
                code="INVALID_INDIAN_PHONE",
            )
        return cleaned

    if not GENERAL_E164_REGEX.match(cleaned):
        raise ValidationError(
            "Enter a valid mobile number in E.164 format.",
            code="INVALID_PHONE_NUMBER",
        )
    return cleaned


def generate_otp_code() -> str:
    """Generate a cryptographically random 6-digit OTP."""
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_otp_code(
    otp_code: str,
    *,
    target_identifier: str,
    purpose: str,
    settings: Settings,
) -> str:
    """Bind OTP hash to target identifier and purpose using HMAC-SHA256."""
    message = f"{purpose}:{target_identifier.lower()}:{otp_code}".encode()
    return hmac.new(settings.secret_key.encode("utf-8"), message, hashlib.sha256).hexdigest()


class OtpService:
    """Handles OTP generation, rate limits, cooldowns, and single-use verification."""

    async def issue_otp(
        self,
        session: AsyncSession,
        *,
        target_identifier: str,
        channel: str,
        purpose: str,
        user_id: uuid.UUID | None,
        client_ip: str,
        rate_limiter: RateLimiter,
        settings: Settings,
    ) -> str:
        """Enforce rate limits/cooldown, invalidate prior OTPs, and persist hashed new OTP."""
        await session.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))

        normalized_target = (
            normalize_phone_e164(target_identifier)
            if channel in {"sms", "whatsapp"}
            else target_identifier.strip().lower()
        )

        # Rate limit by target identifier (max 3 per 15 minutes) AND by IP.
        await rate_limiter.enforce(
            f"rl:otp:target:{purpose}:{normalized_target}",
            limit=settings.otp_phone_limit_count,
            window_seconds=settings.otp_phone_limit_window_seconds,
            message="Too many OTP requests for this identifier. Please wait 15 minutes.",
        )
        await rate_limiter.enforce(
            f"rl:otp:ip:{client_ip}",
            limit=max(10, settings.otp_phone_limit_count * 4),
            window_seconds=settings.otp_phone_limit_window_seconds,
            message="Too many OTP requests from this IP address.",
        )

        now = datetime.now(UTC)
        latest = (
            await session.execute(
                select(OtpVerification)
                .where(
                    OtpVerification.target_identifier == normalized_target,
                    OtpVerification.purpose == purpose,
                )
                .order_by(OtpVerification.created_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()

        if latest is not None and latest.consumed_at is None:
            elapsed = (now - latest.created_at).total_seconds()
            if elapsed < settings.otp_resend_cooldown_seconds:
                retry_after = max(1, int(settings.otp_resend_cooldown_seconds - elapsed))
                raise RateLimitExceededError(
                    f"Please wait {retry_after} seconds before requesting another OTP.",
                    retry_after_seconds=retry_after,
                    code="OTP_RESEND_COOLDOWN",
                )

        # Invalidate any unconsumed OTP for this identifier & purpose.
        await session.execute(
            update(OtpVerification)
            .where(
                OtpVerification.target_identifier == normalized_target,
                OtpVerification.purpose == purpose,
                OtpVerification.consumed_at.is_(None),
            )
            .values(consumed_at=now)
        )

        raw_code = generate_otp_code()
        otp_row = OtpVerification(
            user_id=user_id,
            target_identifier=normalized_target,
            channel=channel,
            purpose=purpose,
            otp_hash=hash_otp_code(
                raw_code,
                target_identifier=normalized_target,
                purpose=purpose,
                settings=settings,
            ),
            attempt_count=0,
            max_attempts=settings.otp_max_attempts,
            expires_at=now + timedelta(seconds=settings.otp_expire_seconds),
        )
        session.add(otp_row)
        await session.flush()
        return raw_code

    async def verify_otp(
        self,
        session: AsyncSession,
        *,
        target_identifier: str,
        purpose: str,
        code: str,
        settings: Settings,
        is_phone: bool = True,
    ) -> OtpVerification:
        """Verify an OTP in constant time, enforcing expiry, max attempts, and single use."""
        await session.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
        normalized_target = (
            normalize_phone_e164(target_identifier)
            if is_phone
            else target_identifier.strip().lower()
        )
        now = datetime.now(UTC)

        record = (
            await session.execute(
                select(OtpVerification)
                .where(
                    OtpVerification.target_identifier == normalized_target,
                    OtpVerification.purpose == purpose,
                    OtpVerification.consumed_at.is_(None),
                )
                .order_by(OtpVerification.created_at.desc())
                .limit(1)
                .with_for_update()
            )
        ).scalar_one_or_none()

        if record is None:
            raise ValidationError("Invalid or expired verification code.", code="OTP_INVALID")

        if record.expires_at <= now:
            record.consumed_at = now
            await session.commit()
            raise ValidationError("Verification code has expired.", code="OTP_EXPIRED")

        if record.attempt_count >= record.max_attempts:
            raise RateLimitExceededError(
                "Maximum OTP verification attempts exceeded.",
                retry_after_seconds=300,
                code="OTP_MAX_ATTEMPTS",
            )

        expected_hash = hash_otp_code(
            code.strip(),
            target_identifier=normalized_target,
            purpose=purpose,
            settings=settings,
        )
        if not hmac.compare_digest(record.otp_hash, expected_hash):
            record.attempt_count += 1
            if record.attempt_count >= record.max_attempts:
                record.consumed_at = now
            await session.commit()
            raise ValidationError("Invalid verification code.", code="OTP_INVALID")

        record.consumed_at = now
        await session.flush()
        return record
