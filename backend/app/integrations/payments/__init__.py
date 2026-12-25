"""Payment gateway adapter registry & factory (Razorpay Route & Cashfree Marketplace)."""

import httpx

from app.core.config import Settings
from app.exceptions import ValidationError
from app.integrations.payments.base import (
    GatewayOrderResult,
    GatewayPaymentStatusResult,
    GatewayPayoutResult,
    GatewayRefundResult,
    GatewayWebhookEvent,
    PaymentGatewayAdapter,
)
from app.integrations.payments.cashfree import CashfreeMarketplaceAdapter
from app.integrations.payments.razorpay import (
    RazorpayAdapter,
    RazorpayClient,
    RazorpayOrderResult,
    RazorpayPayoutResult,
    RazorpayRefundResult,
)

SUPPORTED_PAYMENT_PROVIDERS = frozenset({"razorpay", "cashfree"})


def get_payment_gateway(
    provider: str,
    settings: Settings,
    *,
    transport: httpx.AsyncBaseTransport | None = None,
) -> PaymentGatewayAdapter:
    """Instantiate verified payment gateway adapter for Razorpay or Cashfree."""
    normalized = provider.strip().lower()
    if normalized == "razorpay":
        return RazorpayAdapter(settings, transport=transport)
    if normalized == "cashfree":
        return CashfreeMarketplaceAdapter(settings, transport=transport)
    raise ValidationError(
        f"Unsupported payment provider '{provider}'. Supported: razorpay, cashfree.",
        code="UNSUPPORTED_PAYMENT_PROVIDER",
    )


__all__ = [
    "SUPPORTED_PAYMENT_PROVIDERS",
    "CashfreeMarketplaceAdapter",
    "GatewayOrderResult",
    "GatewayPaymentStatusResult",
    "GatewayPayoutResult",
    "GatewayRefundResult",
    "GatewayWebhookEvent",
    "PaymentGatewayAdapter",
    "RazorpayAdapter",
    "RazorpayClient",
    "RazorpayOrderResult",
    "RazorpayPayoutResult",
    "RazorpayRefundResult",
    "get_payment_gateway",
]
