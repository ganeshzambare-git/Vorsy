"""Identity, session, password history, OTP, and security-event ORM models."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import INET, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Core user identity and authentication state."""

    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "account_type IN ('client','freelancer','admin')",
            name="account_type_valid",
        ),
        CheckConstraint(
            "status IN ('pending_verification','active','suspended','locked','deactivated')",
            name="status_valid",
        ),
        CheckConstraint(
            "auth_provider IN ('password','firebase_email','google','github','linked')",
            name="auth_provider_valid",
        ),
        Index("uq_users_email_lower", text("lower(email)"), unique=True),
        Index("ix_users_status_account_type", "status", "account_type"),
    )

    email: Mapped[str] = mapped_column(String(255), nullable=False)
    phone_e164: Mapped[str | None] = mapped_column(String(20), nullable=True, unique=True)
    password_hash: Mapped[str | None] = mapped_column(Text, nullable=True)
    firebase_uid: Mapped[str | None] = mapped_column(String(128), nullable=True, unique=True)
    auth_provider: Mapped[str] = mapped_column(
        String(32), nullable=False, server_default=text("'password'")
    )
    account_type: Mapped[str] = mapped_column(String(20), nullable=False)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default=text("'pending_verification'")
    )
    email_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    phone_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    mfa_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    mfa_secret_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)
    mfa_recovery_codes_hashes: Mapped[list[str] | None] = mapped_column(JSONB, nullable=True)
    mfa_last_totp_step: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    preferred_currency: Mapped[str] = mapped_column(
        String(3), nullable=False, server_default=text("'INR'")
    )
    country_code: Mapped[str] = mapped_column(
        String(2), nullable=False, server_default=text("'IN'")
    )
    locale: Mapped[str] = mapped_column(
        String(16), nullable=False, server_default=text("'en-IN'")
    )
    timezone: Mapped[str] = mapped_column(
        String(64), nullable=False, server_default=text("'Asia/Kolkata'")
    )
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    sessions: Mapped[list["UserSession"]] = relationship(
        back_populates="user", lazy="raise", passive_deletes=True
    )


class UserSession(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Refresh-token sessions with token-family tracking."""

    __tablename__ = "user_sessions"
    __table_args__ = (
        Index("ix_user_sessions_user_id", "user_id"),
        Index("ix_user_sessions_family_id", "token_family_id"),
        Index("ix_user_sessions_expires_at", "expires_at"),
        Index(
            "ix_user_sessions_active",
            "user_id",
            "expires_at",
            postgresql_where=text("revoked_at IS NULL"),
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    token_family_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    refresh_token_hash: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    ip_address: Mapped[str | None] = mapped_column(INET, nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(512), nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revocation_reason: Mapped[str | None] = mapped_column(String(64), nullable=True)
    mfa_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    step_up_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    user: Mapped[User] = relationship(back_populates="sessions", lazy="raise")


class PasswordHistory(UUIDPrimaryKeyMixin, Base):
    """Immutable history of user password hashes preventing reuse."""

    __tablename__ = "password_history"
    __table_args__ = (
        Index("ix_password_history_user_created", "user_id", text("created_at DESC")),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class OtpVerification(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Purpose-bound OTP verification attempts and rate-limit counters."""

    __tablename__ = "otp_verifications"
    __table_args__ = (
        CheckConstraint("channel IN ('email','sms','whatsapp')", name="channel_valid"),
        CheckConstraint(
            "purpose IN ('email_verify','phone_verify','login_2fa',"
            "'password_reset','payout_confirm','contact_reveal')",
            name="purpose_valid",
        ),
        CheckConstraint("attempt_count >= 0", name="attempt_count_non_negative"),
        CheckConstraint("max_attempts > 0", name="max_attempts_positive"),
        Index(
            "ix_otp_verifications_lookup",
            "target_identifier",
            "purpose",
            text("expires_at DESC"),
        ),
        Index(
            "ix_otp_verifications_active",
            "target_identifier",
            "purpose",
            text("expires_at DESC"),
            postgresql_where=text("consumed_at IS NULL"),
        ),
    )

    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True
    )
    target_identifier: Mapped[str] = mapped_column(String(255), nullable=False)
    channel: Mapped[str] = mapped_column(String(16), nullable=False)
    purpose: Mapped[str] = mapped_column(String(32), nullable=False)
    otp_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    attempt_count: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, server_default=text("0")
    )
    max_attempts: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, server_default=text("5")
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class SecurityEvent(UUIDPrimaryKeyMixin, Base):
    """Append-only authentication and security telemetry log."""

    __tablename__ = "security_events"
    __table_args__ = (
        CheckConstraint(
            "event_type IN ('login_success','login_failed','account_locked',"
            "'password_changed','mfa_enabled','mfa_disabled','session_revoked',"
            "'token_reuse_detected')",
            name="event_type_valid",
        ),
        Index("ix_security_events_user_created", "user_id", text("created_at DESC")),
        Index("ix_security_events_type_created", "event_type", text("created_at DESC")),
    )

    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    event_type: Mapped[str] = mapped_column(String(48), nullable=False)
    ip_address: Mapped[str | None] = mapped_column(INET, nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(512), nullable=True)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(
        "metadata", JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
