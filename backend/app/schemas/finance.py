"""Strict Pydantic schemas for Phase 3 payments, ledger, refunds, payouts, disputes, reviews."""

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.profiles import AttachmentSummaryResponse, sanitize_clean_text


class StrictFinanceRequest(BaseModel):
    """Base strict request schema rejecting unexpected fields."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, populate_by_name=True)


class PaymentOrderCreateRequest(StrictFinanceRequest):
    """Initiate payment gateway escrow order for an authoritative milestone."""

    milestone_id: uuid.UUID
    provider: Literal["razorpay", "cashfree"] | None = None
    amount: Decimal | str | None = None
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    idempotency_key: str | None = Field(default=None, min_length=8, max_length=128)


class PaymentOrderResponse(BaseModel):
    """Payment order initialization payload for Screen 11 checkout."""

    payment_id: uuid.UUID
    contract_id: uuid.UUID
    milestone_id: uuid.UUID
    gateway_name: str
    gateway_order_id: str
    gateway_key_id: str
    payment_session_id: str | None = None
    sandbox_mode: bool
    gross_amount_minor: int
    platform_fee_minor: int
    tax_minor: int
    net_escrow_minor: int
    currency_code: str
    status: str
    fee_rule_id: str | None = None
    fee_breakdown_snapshot: dict[str, Any] | None = None


class PaymentVerifyRequest(StrictFinanceRequest):
    """Verify Razorpay checkout payment signature."""

    gateway_order_id: str = Field(min_length=4, max_length=128)
    gateway_payment_id: str = Field(min_length=4, max_length=128)
    gateway_signature: str = Field(min_length=16, max_length=256)


class PaymentResponse(BaseModel):
    """Escrow payment receipt DTO."""

    id: uuid.UUID
    contract_id: uuid.UUID
    milestone_id: uuid.UUID | None
    payer_user_id: uuid.UUID
    gateway_name: str
    payment_method: str | None = None
    gateway_order_id: str | None
    gateway_payment_id: str | None
    gateway_response_meta: dict[str, Any] | None = None
    gross_amount_minor: int
    platform_fee_minor: int
    tax_minor: int
    net_escrow_minor: int
    currency_code: str
    status: str
    fee_rule_id: str | None = None
    fee_breakdown_snapshot: dict[str, Any] | None = None
    captured_at: datetime | None
    created_at: datetime


class WebhookAckResponse(BaseModel):
    """Razorpay webhook verification outcome."""

    received: bool
    duplicate: bool
    event_id: str
    processing_status: str


class RefundCreateRequest(StrictFinanceRequest):
    """Client pre-work or Admin Finance refund request."""

    payment_id: uuid.UUID
    amount_minor: int | None = Field(default=None, gt=0)
    reason: str = Field(min_length=5, max_length=1000)
    dispute_id: uuid.UUID | None = None

    @field_validator("reason")
    @classmethod
    def clean_reason(cls, value: str) -> str:
        cleaned = sanitize_clean_text(value)
        if not cleaned or len(cleaned) < 5:
            raise ValueError("Refund reason must contain at least 5 characters.")
        return cleaned


class RefundResponse(BaseModel):
    """Refund lifecycle record."""

    id: uuid.UUID
    payment_id: uuid.UUID
    dispute_id: uuid.UUID | None
    gateway_refund_id: str | None
    amount_minor: int
    currency_code: str
    reason: str
    status: str
    processed_at: datetime | None
    created_at: datetime


class PayoutRequestCreate(StrictFinanceRequest):
    """Explicit freelancer payout request for an approved, undisputed milestone."""

    milestone_id: uuid.UUID
    notes: str | None = Field(default=None, max_length=500)


class PayoutResponse(BaseModel):
    """Freelancer milestone payout record."""

    id: uuid.UUID
    freelancer_id: uuid.UUID
    milestone_id: uuid.UUID
    gateway_name: str
    gateway_payout_id: str | None
    gross_amount_minor: int
    withholding_tax_minor: int
    net_payout_minor: int
    currency_code: str
    status: str
    failure_reason: str | None
    settled_at: datetime | None
    created_at: datetime


class AdminPayoutSettleRequest(StrictFinanceRequest):
    """Admin Finance Manager payout settlement trigger."""

    notes: str | None = Field(default=None, max_length=500)


class LedgerEntryResponse(BaseModel):
    """Immutable double-entry ledger row."""

    id: uuid.UUID
    entry_group_id: uuid.UUID
    account_scope: str
    owner_user_id: uuid.UUID | None
    payment_id: uuid.UUID | None
    payout_id: uuid.UUID | None
    refund_id: uuid.UUID | None
    direction: str
    amount_minor: int
    currency_code: str
    description: str
    created_at: datetime


class AdminPaymentListResponse(BaseModel):
    """Paginated Admin payments console response with totals by status and method."""

    items: list[PaymentResponse]
    total: int
    page: int
    page_size: int
    total_captured_minor: int
    total_pending_minor: int
    total_failed_minor: int
    total_refunded_minor: int
    counts_by_status: dict[str, int]
    counts_by_method: dict[str, int]


class AdminLedgerListResponse(BaseModel):
    """Paginated read-only admin ledger view with global debit/credit reconciliation."""

    items: list[LedgerEntryResponse]
    total: int
    page: int
    page_size: int
    total_debits_minor: int
    total_credits_minor: int
    ledger_balanced: bool


class FinanceSummaryResponse(BaseModel):
    """Admin finance & double-entry reconciliation summary."""

    total_debits_minor: int
    total_credits_minor: int
    ledger_balanced: bool
    escrow_held_minor: int
    platform_revenue_minor: int
    tax_payable_minor: int
    freelancer_payable_minor: int
    refund_clearing_minor: int
    queued_payouts_count: int
    open_disputes_count: int
    recent_payments: list[PaymentResponse]
    recent_payouts: list[PayoutResponse]
    recent_refunds: list[RefundResponse]


class DisputeCreateRequest(StrictFinanceRequest):
    """Open formal dispute on an active contract or milestone (7-day evidence window)."""

    contract_id: uuid.UUID
    milestone_id: uuid.UUID | None = None
    reason_code: Literal[
        "quality_deficiency",
        "missed_deadline",
        "scope_disagreement",
        "non_payment",
        "safety_violation",
        "other",
    ]
    description: str = Field(min_length=20, max_length=4000)
    evidence_attachment_ids: list[uuid.UUID] = Field(default_factory=list, max_length=10)

    @field_validator("description")
    @classmethod
    def clean_desc(cls, value: str) -> str:
        cleaned = sanitize_clean_text(value)
        if not cleaned or len(cleaned) < 20:
            raise ValueError("Dispute description must contain at least 20 characters.")
        return cleaned


class DisputeEvidenceRequest(StrictFinanceRequest):
    """Submit additional clean scanned evidence within 7-day dispute window."""

    attachment_ids: list[uuid.UUID] = Field(min_length=1, max_length=10)


class DisputeResolveRequest(StrictFinanceRequest):
    """Admin resolution deciding full client refund, freelancer release, or split."""

    resolution: Literal["resolved_client", "resolved_freelancer", "resolved_split", "closed"]
    resolution_notes: str = Field(min_length=10, max_length=2000)
    split_client_minor: int | None = Field(default=None, ge=0)
    split_freelancer_minor: int | None = Field(default=None, ge=0)

    @field_validator("resolution_notes")
    @classmethod
    def clean_res_notes(cls, value: str) -> str:
        cleaned = sanitize_clean_text(value)
        if not cleaned or len(cleaned) < 10:
            raise ValueError("Resolution notes must contain at least 10 characters.")
        return cleaned


class DisputeResponse(BaseModel):
    """Dispute detail record including clean evidence attachments."""

    id: uuid.UUID
    contract_id: uuid.UUID
    milestone_id: uuid.UUID | None
    opened_by_user_id: uuid.UUID
    assigned_admin_id: uuid.UUID | None
    reason_code: str
    description: str
    status: str
    evidence_deadline_at: datetime | None
    evidence_attachments: list[AttachmentSummaryResponse] = Field(default_factory=list)
    resolution_notes: str | None
    resolution_split_client_minor: int | None
    resolution_split_freelancer_minor: int | None
    resolved_at: datetime | None
    created_at: datetime


class ReviewDimensions(StrictFinanceRequest):
    """BR-012 approved 5-dimension contract review rubric (1-5 integer scale)."""

    quality_of_work: int = Field(ge=1, le=5)
    communication: int = Field(ge=1, le=5)
    timeliness: int = Field(ge=1, le=5)
    professionalism: int = Field(ge=1, le=5)
    value_for_money: int = Field(ge=1, le=5)

    def computed_overall_rating(self) -> int:
        """Compute rounded overall 1-5 score using exact arithmetic."""
        total = (
            self.quality_of_work
            + self.communication
            + self.timeliness
            + self.professionalism
            + self.value_for_money
        )
        return (total + 2) // 5


class ReviewCreateRequest(StrictFinanceRequest):
    """Submit mutual contract rating & feedback (14-day blind window)."""

    rating: int | None = Field(default=None, ge=1, le=5)
    dimensions: ReviewDimensions | None = None
    comment: str | None = Field(default=None, max_length=2000)

    @field_validator("comment")
    @classmethod
    def clean_comment(cls, value: str | None) -> str | None:
        return sanitize_clean_text(value)

    @model_validator(mode="after")
    def ensure_rating_or_dimensions(self) -> "ReviewCreateRequest":
        if self.rating is None and self.dimensions is None:
            raise ValueError("Either rating or 5-dimension review scores must be provided.")
        if self.rating is None and self.dimensions is not None:
            self.rating = self.dimensions.computed_overall_rating()
        return self


class DirectReviewCreateRequest(StrictFinanceRequest):
    """POST /api/v1/reviews payload requiring contract_id and all 5 BR-012 dimensions."""

    contract_id: uuid.UUID
    dimensions: ReviewDimensions
    rating: int | None = Field(default=None, ge=1, le=5)
    comment: str | None = Field(default=None, max_length=2000)

    @field_validator("comment")
    @classmethod
    def clean_comment(cls, value: str | None) -> str | None:
        return sanitize_clean_text(value)

    @model_validator(mode="after")
    def populate_rating_from_dimensions(self) -> "DirectReviewCreateRequest":
        if self.rating is None:
            self.rating = self.dimensions.computed_overall_rating()
        return self


class ReviewModerateRequest(StrictFinanceRequest):
    """Admin review moderation action."""

    moderated_status: Literal["visible", "flagged", "hidden"]


class ReviewResponse(BaseModel):
    """Mutual review DTO."""

    id: uuid.UUID
    contract_id: uuid.UUID
    reviewer_user_id: uuid.UUID
    reviewee_user_id: uuid.UUID
    rating: int
    dimensions: dict[str, int] | None = None
    comment: str | None
    is_published: bool
    moderated_status: str
    blind_window_ends_at: datetime | None
    published_at: datetime | None
    created_at: datetime


class NotificationResponse(BaseModel):
    """User notification item."""

    id: uuid.UUID
    category: str
    title: str
    body: str
    action_url: str | None
    is_read: bool
    read_at: datetime | None
    created_at: datetime


class NotificationListResponse(BaseModel):
    """Notifications + unread count for header bell."""

    items: list[NotificationResponse]
    unread_count: int
