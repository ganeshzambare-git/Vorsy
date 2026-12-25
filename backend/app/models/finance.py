"""Payments, payouts, payment gateway events, refunds, and immutable ledger ORM models."""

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
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class Payment(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Inbound client payments funding contracts and milestones."""

    __tablename__ = "payments"
    __table_args__ = (
        CheckConstraint("gross_amount_minor > 0", name="gross_amount_positive"),
        CheckConstraint("platform_fee_minor >= 0", name="platform_fee_non_negative"),
        CheckConstraint("tax_minor >= 0", name="tax_non_negative"),
        CheckConstraint("net_escrow_minor >= 0", name="net_escrow_non_negative"),
        CheckConstraint(
            "status IN ('initiated','pending','captured','failed',"
            "'refunded','partially_refunded')",
            name="status_valid",
        ),
        Index("ix_payments_contract_status", "contract_id", "status"),
        Index("ix_payments_gateway_payment_id", "gateway_payment_id"),
    )

    contract_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("contracts.id", ondelete="RESTRICT"), nullable=False
    )
    milestone_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("milestones.id", ondelete="RESTRICT"), nullable=True
    )
    payer_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    idempotency_key: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    request_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    gateway_name: Mapped[str] = mapped_column(String(32), nullable=False)
    payment_method: Mapped[str | None] = mapped_column(String(32), nullable=True)
    gateway_order_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    gateway_payment_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    gateway_response_meta: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    fee_rule_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    fee_breakdown_snapshot: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    gross_amount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    platform_fee_minor: Mapped[int] = mapped_column(
        BigInteger, nullable=False, server_default=text("0")
    )
    tax_minor: Mapped[int] = mapped_column(
        BigInteger, nullable=False, server_default=text("0")
    )
    net_escrow_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency_code: Mapped[str] = mapped_column(
        String(3), nullable=False, server_default=text("'INR'")
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'initiated'")
    )
    captured_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Payout(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Outbound freelancer disbursements tied to released milestones."""

    __tablename__ = "payouts"
    __table_args__ = (
        CheckConstraint("gross_amount_minor > 0", name="gross_amount_positive"),
        CheckConstraint("withholding_tax_minor >= 0", name="withholding_tax_non_negative"),
        CheckConstraint("net_payout_minor >= 0", name="net_payout_non_negative"),
        CheckConstraint(
            "status IN ('queued','processing','settled','failed','reversed')",
            name="status_valid",
        ),
        Index("ix_payouts_freelancer_status", "freelancer_id", "status"),
        Index("ix_payouts_milestone", "milestone_id"),
    )

    freelancer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("freelancer_profiles.id", ondelete="RESTRICT"),
        nullable=False,
    )
    milestone_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("milestones.id", ondelete="RESTRICT"), nullable=False
    )
    idempotency_key: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    gateway_name: Mapped[str] = mapped_column(String(32), nullable=False)
    gateway_payout_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    gross_amount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    withholding_tax_minor: Mapped[int] = mapped_column(
        BigInteger, nullable=False, server_default=text("0")
    )
    net_payout_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency_code: Mapped[str] = mapped_column(
        String(3), nullable=False, server_default=text("'INR'")
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'queued'")
    )
    failure_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    settled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class PaymentGatewayEvent(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Idempotent log of payment gateway webhook events and reference records."""

    __tablename__ = "payment_gateway_events"
    __table_args__ = (
        UniqueConstraint(
            "gateway_name",
            "gateway_event_id",
            name="uq_payment_gateway_events_gateway_event",
        ),
        CheckConstraint(
            "processing_status IN ('received','processed','ignored','failed')",
            name="processing_status_valid",
        ),
        Index("ix_payment_gateway_events_payment", "payment_id"),
    )

    payment_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("payments.id", ondelete="RESTRICT"), nullable=True
    )
    gateway_name: Mapped[str] = mapped_column(String(32), nullable=False)
    gateway_event_id: Mapped[str] = mapped_column(String(128), nullable=False)
    event_type: Mapped[str] = mapped_column(String(64), nullable=False)
    signature_verified: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    processing_status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'received'")
    )
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    received_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Refund(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Full or partial refunds linked to payments and optional disputes."""

    __tablename__ = "refunds"
    __table_args__ = (
        CheckConstraint("amount_minor > 0", name="amount_positive"),
        CheckConstraint(
            "status IN ('requested','processing','succeeded','failed')",
            name="status_valid",
        ),
        Index("ix_refunds_payment_status", "payment_id", "status"),
    )

    payment_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("payments.id", ondelete="RESTRICT"), nullable=False
    )
    dispute_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("disputes.id", ondelete="RESTRICT"), nullable=True
    )
    initiated_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    idempotency_key: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    gateway_refund_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    amount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency_code: Mapped[str] = mapped_column(
        String(3), nullable=False, server_default=text("'INR'")
    )
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'requested'")
    )
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class TransactionsLedger(UUIDPrimaryKeyMixin, Base):
    """Immutable append-only financial ledger entries."""

    __tablename__ = "transactions_ledger"
    __table_args__ = (
        CheckConstraint(
            "account_scope IN ('client_funding','platform_escrow','platform_revenue',"
            "'tax_payable','freelancer_payable','refund_clearing')",
            name="account_scope_valid",
        ),
        CheckConstraint("direction IN ('debit','credit')", name="direction_valid"),
        CheckConstraint("amount_minor > 0", name="amount_positive"),
        Index("ix_ledger_group", "entry_group_id"),
        Index("ix_ledger_owner_created", "owner_user_id", text("created_at DESC")),
    )

    entry_group_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    account_scope: Mapped[str] = mapped_column(String(32), nullable=False)
    owner_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )
    payment_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("payments.id", ondelete="RESTRICT"), nullable=True
    )
    payout_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("payouts.id", ondelete="RESTRICT"), nullable=True
    )
    refund_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("refunds.id", ondelete="RESTRICT"), nullable=True
    )
    direction: Mapped[str] = mapped_column(String(6), nullable=False)
    amount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency_code: Mapped[str] = mapped_column(
        String(3), nullable=False, server_default=text("'INR'")
    )
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
