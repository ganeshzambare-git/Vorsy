"""Unified payment gateway abstraction layer for VORKSY dual providers (Task A2.2.02)."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any


@dataclass(slots=True)
class GatewayOrderResult:
    """Unified provider order initialization response."""

    provider: str
    order_id: str
    amount_minor: int
    currency: str
    key_id: str
    sandbox: bool
    payment_session_id: str | None = None
    extra: dict[str, Any] = field(default_factory=dict)


@dataclass(slots=True)
class GatewayPaymentStatusResult:
    """Authoritative order/payment status queried from payment gateway."""

    provider: str
    order_id: str
    payment_id: str | None
    status: str  # initiated | pending | captured | failed
    amount_minor: int | None
    currency: str
    sandbox: bool
    raw_status: str
    payment_method: str | None = None
    gateway_meta: dict[str, Any] | None = None


@dataclass(slots=True)
class GatewayRefundResult:
    """Unified provider refund execution result."""

    provider: str
    refund_id: str
    amount_minor: int
    status: str  # processing | processed | failed
    sandbox: bool


@dataclass(slots=True)
class GatewayPayoutResult:
    """Unified provider disbursement/transfer result."""

    provider: str
    payout_id: str
    amount_minor: int
    status: str  # queued | processing | processed | failed
    sandbox: bool


@dataclass(slots=True)
class GatewayWebhookEvent:
    """Normalized provider webhook payload metadata after signature verification."""

    provider: str
    event_id: str
    event_type: str
    gateway_order_id: str | None
    gateway_payment_id: str | None
    gateway_refund_id: str | None
    status: str | None
    raw_payload: dict[str, Any]
    amount_minor: int | None = None
    currency: str | None = None
    payment_method: str | None = None
    gateway_meta: dict[str, Any] | None = None


class PaymentGatewayAdapter(ABC):
    """Abstract payment provider adapter supporting Razorpay Route & Cashfree Marketplace."""

    provider_name: str

    @property
    @abstractmethod
    def is_configured(self) -> bool:
        """Return True when real provider API credentials are configured."""

    @abstractmethod
    async def create_order(
        self,
        *,
        amount_minor: int,
        currency: str,
        receipt: str,
        notes: dict[str, str] | None = None,
        idempotency_key: str | None = None,
    ) -> GatewayOrderResult:
        """Initialize an escrow order at the payment gateway."""

    @abstractmethod
    async def get_payment_status(
        self,
        *,
        order_id: str,
        payment_id: str | None = None,
    ) -> GatewayPaymentStatusResult:
        """Fetch authoritative payment/order state for timeout reconciliation & polling."""

    @abstractmethod
    async def create_refund(
        self,
        *,
        gateway_payment_id: str,
        amount_minor: int,
        order_id: str | None = None,
        refund_idempotency_key: str | None = None,
        notes: dict[str, str] | None = None,
    ) -> GatewayRefundResult:
        """Issue a full or partial refund through the payment gateway."""

    @abstractmethod
    async def create_payout(
        self,
        *,
        reference_id: str,
        amount_minor: int,
        currency: str,
        narration: str,
    ) -> GatewayPayoutResult:
        """Execute a freelancer payout transfer through the payment gateway."""

    @abstractmethod
    def verify_webhook_signature(
        self,
        *,
        raw_body: bytes,
        headers: dict[str, str],
    ) -> bool:
        """Verify provider-specific HMAC webhook signature (fail-closed)."""

    @abstractmethod
    def parse_webhook_event(
        self,
        *,
        payload: dict[str, Any],
        headers: dict[str, str],
    ) -> GatewayWebhookEvent:
        """Normalize provider-specific webhook body into unified GatewayWebhookEvent."""
