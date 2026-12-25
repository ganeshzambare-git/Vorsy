"""Backward-compatible re-export of RazorpayAdapter as RazorpayClient."""

from app.integrations.payments.razorpay import (
    RazorpayAdapter,
    RazorpayClient,
    RazorpayOrderResult,
    RazorpayPayoutResult,
    RazorpayRefundResult,
)

__all__ = [
    "RazorpayAdapter",
    "RazorpayClient",
    "RazorpayOrderResult",
    "RazorpayPayoutResult",
    "RazorpayRefundResult",
]
