"""Razorpay Route payment gateway adapter implementing PaymentGatewayAdapter."""

import hashlib
import hmac
import uuid
from typing import Any

import httpx
import structlog

from app.core.config import Settings
from app.exceptions import ServiceUnavailableError
from app.integrations.payments.base import (
    GatewayOrderResult,
    GatewayPaymentStatusResult,
    GatewayPayoutResult,
    GatewayRefundResult,
    GatewayWebhookEvent,
    PaymentGatewayAdapter,
)

logger = structlog.get_logger(__name__)

# Backward-compatible type aliases exported by razorpay_client.py
RazorpayOrderResult = GatewayOrderResult
RazorpayRefundResult = GatewayRefundResult
RazorpayPayoutResult = GatewayPayoutResult


class RazorpayAdapter(PaymentGatewayAdapter):
    """Async Razorpay Route adapter supporting live HTTPS APIs and local sandbox mode."""

    provider_name = "razorpay"

    def __init__(self, settings: Settings, *, transport: httpx.AsyncBaseTransport | None = None):
        self._settings = settings
        self._transport = transport

    @property
    def is_configured(self) -> bool:
        """Return True when real Razorpay API credentials are configured."""
        return bool(self._settings.razorpay_key_id and self._settings.razorpay_key_secret)

    def _derive_sandbox_hmac_key(self, purpose: bytes) -> str:
        return hmac.new(self._settings.secret_key.encode(), purpose, hashlib.sha256).hexdigest()

    def _effective_key_secret(self) -> str:
        if self._settings.razorpay_key_secret:
            return self._settings.razorpay_key_secret
        if self._settings.environment in {"development", "testing"}:
            return self._derive_sandbox_hmac_key(b"vorksy-razorpay-checkout-sandbox")
        raise ServiceUnavailableError(
            "Razorpay key secret is not configured in this environment.",
            code="RAZORPAY_NOT_CONFIGURED",
        )

    def _effective_webhook_secret(self) -> str:
        if self._settings.razorpay_webhook_secret:
            return self._settings.razorpay_webhook_secret
        if self._settings.environment in {"development", "testing"}:
            return self._derive_sandbox_hmac_key(b"vorksy-razorpay-webhook-sandbox")
        raise ServiceUnavailableError(
            "Razorpay webhook secret is not configured in this environment.",
            code="RAZORPAY_WEBHOOK_NOT_CONFIGURED",
        )

    def _normalize_headers(self, headers: dict[str, str]) -> dict[str, str]:
        return {k.lower(): v for k, v in headers.items()}

    async def create_order(
        self,
        *,
        amount_minor: int,
        currency: str,
        receipt: str,
        notes: dict[str, str] | None = None,
        idempotency_key: str | None = None,
    ) -> GatewayOrderResult:
        """Create a Razorpay order (live API when configured, deterministic sandbox otherwise)."""
        if not self.is_configured:
            if self._settings.environment not in {"development", "testing"}:
                raise ServiceUnavailableError(
                    "Razorpay credentials are required outside development/testing.",
                    code="RAZORPAY_NOT_CONFIGURED",
                )
            order_id = f"order_sbx_{uuid.uuid4().hex[:14]}"
            logger.info(
                "razorpay_order_sandbox",
                order_id=order_id,
                amount_minor=amount_minor,
                currency=currency,
                receipt=receipt,
            )
            return GatewayOrderResult(
                provider=self.provider_name,
                order_id=order_id,
                amount_minor=amount_minor,
                currency=currency,
                key_id="rzp_test_sandbox",
                sandbox=True,
            )

        payload: dict[str, Any] = {
            "amount": amount_minor,
            "currency": currency,
            "receipt": receipt[:40],
            "payment_capture": 1,
            "notes": notes or {},
        }
        headers = {"X-Idempotency-Key": idempotency_key} if idempotency_key else {}
        try:
            async with httpx.AsyncClient(
                base_url=self._settings.razorpay_base_url,
                timeout=self._settings.razorpay_timeout_seconds,
                transport=self._transport,
            ) as client:
                resp = await client.post(
                    "/orders",
                    auth=(self._settings.razorpay_key_id, self._settings.razorpay_key_secret),
                    headers=headers,
                    json=payload,
                )
        except httpx.TimeoutException as exc:
            logger.warning("razorpay_order_timeout", receipt=receipt)
            raise ServiceUnavailableError(
                "Payment gateway timed out while creating order.",
                code="PAYMENT_GATEWAY_TIMEOUT",
            ) from exc
        except httpx.TransportError as exc:
            logger.warning("razorpay_order_transport_error", receipt=receipt)
            raise ServiceUnavailableError(
                "Payment gateway connection error while creating order.",
                code="PAYMENT_GATEWAY_ERROR",
            ) from exc

        if resp.status_code >= 400:
            logger.warning("razorpay_order_failed", status_code=resp.status_code)
            raise ServiceUnavailableError(
                "Payment gateway failed to initialize checkout order.",
                code="PAYMENT_GATEWAY_ERROR",
            )
        body = resp.json()
        return GatewayOrderResult(
            provider=self.provider_name,
            order_id=str(body["id"]),
            amount_minor=int(body.get("amount", amount_minor)),
            currency=str(body.get("currency", currency)),
            key_id=self._settings.razorpay_key_id,
            sandbox=False,
        )

    async def get_payment_status(
        self,
        *,
        order_id: str,
        payment_id: str | None = None,
    ) -> GatewayPaymentStatusResult:
        """Query Razorpay /orders/{id}/payments for authoritative timeout reconciliation."""
        if not self.is_configured:
            if self._settings.environment not in {"development", "testing"}:
                raise ServiceUnavailableError(
                    "Razorpay credentials are required outside development/testing.",
                    code="RAZORPAY_NOT_CONFIGURED",
                )
            return GatewayPaymentStatusResult(
                provider=self.provider_name,
                order_id=order_id,
                payment_id=payment_id,
                status="pending",
                amount_minor=None,
                currency="INR",
                sandbox=True,
                raw_status="attempted",
            )

        try:
            async with httpx.AsyncClient(
                base_url=self._settings.razorpay_base_url,
                timeout=self._settings.razorpay_timeout_seconds,
                transport=self._transport,
            ) as client:
                resp = await client.get(
                    f"/orders/{order_id}/payments",
                    auth=(self._settings.razorpay_key_id, self._settings.razorpay_key_secret),
                )
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            logger.warning("razorpay_status_lookup_error", order_id=order_id)
            raise ServiceUnavailableError(
                "Unable to reconcile Razorpay payment status.",
                code="PAYMENT_GATEWAY_TIMEOUT",
            ) from exc

        if resp.status_code >= 400:
            raise ServiceUnavailableError(
                "Payment gateway rejected status lookup.",
                code="PAYMENT_GATEWAY_ERROR",
            )
        items = resp.json().get("items", []) if isinstance(resp.json(), dict) else []
        captured = next((item for item in items if item.get("status") == "captured"), None)
        chosen = captured or (items[0] if items else {})
        raw_status = str(chosen.get("status", "created"))
        status_map = {
            "captured": "captured",
            "authorized": "pending",
            "created": "initiated",
            "failed": "failed",
        }
        chosen_method, chosen_meta = self._extract_safe_payment_meta(chosen)
        return GatewayPaymentStatusResult(
            provider=self.provider_name,
            order_id=order_id,
            payment_id=str(chosen["id"]) if chosen.get("id") else payment_id,
            status=status_map.get(raw_status, "pending"),
            amount_minor=int(chosen["amount"]) if chosen.get("amount") is not None else None,
            currency=str(chosen.get("currency", "INR")),
            sandbox=False,
            raw_status=raw_status,
            payment_method=chosen_method,
            gateway_meta=chosen_meta,
        )

    @staticmethod
    def _extract_safe_payment_meta(
        entity: dict[str, Any],
    ) -> tuple[str | None, dict[str, Any] | None]:
        """Extract non-sensitive Razorpay payment method metadata (never card PAN/CVV/PIN)."""
        if not entity:
            return None, None
        raw_method = str(entity.get("method") or "").strip().lower() or None
        meta: dict[str, Any] = {}
        if raw_method:
            meta["method"] = raw_method
        if entity.get("vpa"):
            meta["vpa"] = str(entity["vpa"])[:64]
        if entity.get("bank"):
            meta["bank"] = str(entity["bank"])[:32]
        if entity.get("wallet"):
            meta["wallet"] = str(entity["wallet"])[:32]
        card_info = entity.get("card")
        if isinstance(card_info, dict):
            if card_info.get("last4"):
                meta["card_last4"] = str(card_info["last4"])[:4]
            if card_info.get("network"):
                meta["card_network"] = str(card_info["network"])[:32]
            if card_info.get("type"):
                meta["card_type"] = str(card_info["type"])[:24]
        if entity.get("status"):
            meta["gateway_status"] = str(entity["status"])[:32]
        return raw_method, (meta or None)

    async def fetch_payment_details(
        self, *, payment_id: str
    ) -> tuple[str | None, str | None, dict[str, Any] | None]:
        """Fetch authoritative payment status and safe method metadata from Razorpay."""
        if not self.is_configured:
            if self._settings.environment not in {"development", "testing"}:
                raise ServiceUnavailableError(
                    "Razorpay credentials are required outside development/testing.",
                    code="RAZORPAY_NOT_CONFIGURED",
                )
            return "captured", "upi", {"method": "upi", "sandbox": True}

        try:
            async with httpx.AsyncClient(
                base_url=self._settings.razorpay_base_url,
                timeout=self._settings.razorpay_timeout_seconds,
                transport=self._transport,
            ) as client:
                resp = await client.get(
                    f"/payments/{payment_id}",
                    auth=(self._settings.razorpay_key_id, self._settings.razorpay_key_secret),
                )
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            raise ServiceUnavailableError(
                "Unable to verify Razorpay payment details.",
                code="PAYMENT_GATEWAY_TIMEOUT",
            ) from exc
        if resp.status_code >= 400:
            raise ServiceUnavailableError(
                "Payment gateway rejected payment lookup.",
                code="PAYMENT_GATEWAY_ERROR",
            )
        entity = resp.json() if isinstance(resp.json(), dict) else {}
        method, meta = self._extract_safe_payment_meta(entity)
        gw_status = str(entity.get("status") or "created").lower()
        return gw_status, method, meta

    def verify_checkout_signature(
        self,
        *,
        order_id: str,
        payment_id: str,
        signature: str,
    ) -> bool:
        """Constant-time HMAC-SHA256 verification of Razorpay checkout response."""
        secret = self._effective_key_secret().encode()
        message = f"{order_id}|{payment_id}".encode()
        expected = hmac.new(secret, message, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, signature.strip().lower())

    def verify_payment_signature(
        self,
        *,
        order_id: str,
        payment_id: str,
        signature: str,
    ) -> bool:
        """Backward-compatible alias for verify_checkout_signature."""
        return self.verify_checkout_signature(
            order_id=order_id,
            payment_id=payment_id,
            signature=signature,
        )

    def verify_webhook_signature(
        self,
        *,
        raw_body: bytes,
        headers: dict[str, str],
    ) -> bool:
        """Verify X-Razorpay-Signature against raw request bytes."""
        norm = self._normalize_headers(headers)
        signature = norm.get("x-razorpay-signature", "")
        if not signature:
            return False
        secret = self._effective_webhook_secret().encode()
        expected = hmac.new(secret, raw_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, signature.strip().lower())

    def verify_webhook_body_signature(self, *, raw_body: bytes, signature: str | None) -> bool:
        """Legacy helper preserving existing X-Razorpay-Signature validation interface."""
        if not signature:
            return False
        return self.verify_webhook_signature(
            raw_body=raw_body,
            headers={"X-Razorpay-Signature": signature},
        )

    def parse_webhook_event(
        self,
        *,
        payload: dict[str, Any],
        headers: dict[str, str],
    ) -> GatewayWebhookEvent:
        """Normalize Razorpay webhook JSON into GatewayWebhookEvent."""
        norm = self._normalize_headers(headers)
        event_type = str(payload.get("event") or "").strip()
        event_id_hdr = norm.get("x-razorpay-event-id")
        raw_id = event_id_hdr or payload.get("event_id") or payload.get("id")
        payment_entity = (
            payload.get("payload", {}).get("payment", {}).get("entity", {})
            if isinstance(payload.get("payload"), dict)
            else {}
        )
        refund_entity = (
            payload.get("payload", {}).get("refund", {}).get("entity", {})
            if isinstance(payload.get("payload"), dict)
            else {}
        )
        gateway_order_id = payment_entity.get("order_id")
        gateway_payment_id = payment_entity.get("id") or refund_entity.get("payment_id")
        gateway_refund_id = refund_entity.get("id")
        event_id = (
            str(raw_id)
            if raw_id
            else f"rzp:{event_type}:{gateway_payment_id or gateway_refund_id or gateway_order_id}"
        )
        status = str(payment_entity.get("status") or refund_entity.get("status") or "") or None
        raw_amount = payment_entity.get("amount") or refund_entity.get("amount")
        amount_minor = int(raw_amount) if raw_amount is not None else None
        raw_curr = payment_entity.get("currency") or refund_entity.get("currency")
        currency = str(raw_curr).upper() if raw_curr else None
        method, meta = self._extract_safe_payment_meta(payment_entity)
        return GatewayWebhookEvent(
            provider=self.provider_name,
            event_id=event_id,
            event_type=event_type,
            gateway_order_id=str(gateway_order_id) if gateway_order_id else None,
            gateway_payment_id=str(gateway_payment_id) if gateway_payment_id else None,
            gateway_refund_id=str(gateway_refund_id) if gateway_refund_id else None,
            status=status,
            raw_payload=payload,
            amount_minor=amount_minor,
            currency=currency,
            payment_method=method,
            gateway_meta=meta,
        )

    async def create_refund(
        self,
        *,
        gateway_payment_id: str,
        amount_minor: int,
        order_id: str | None = None,
        refund_idempotency_key: str | None = None,
        notes: dict[str, str] | None = None,
    ) -> GatewayRefundResult:
        """Issue a full or partial Razorpay refund."""
        del order_id
        if not self.is_configured:
            if self._settings.environment not in {"development", "testing"}:
                raise ServiceUnavailableError(
                    "Razorpay credentials are required outside development/testing.",
                    code="RAZORPAY_NOT_CONFIGURED",
                )
            return GatewayRefundResult(
                provider=self.provider_name,
                refund_id=f"rfnd_sbx_{uuid.uuid4().hex[:14]}",
                amount_minor=amount_minor,
                status="processed",
                sandbox=True,
            )

        headers = {"X-Idempotency-Key": refund_idempotency_key} if refund_idempotency_key else {}
        try:
            async with httpx.AsyncClient(
                base_url=self._settings.razorpay_base_url,
                timeout=self._settings.razorpay_timeout_seconds,
                transport=self._transport,
            ) as client:
                resp = await client.post(
                    f"/payments/{gateway_payment_id}/refund",
                    auth=(self._settings.razorpay_key_id, self._settings.razorpay_key_secret),
                    headers=headers,
                    json={"amount": amount_minor, "notes": notes or {}},
                )
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            logger.warning("razorpay_refund_timeout", gateway_payment_id=gateway_payment_id)
            raise ServiceUnavailableError(
                "Payment gateway timed out while initiating refund.",
                code="PAYMENT_GATEWAY_TIMEOUT",
            ) from exc

        if resp.status_code >= 400:
            logger.warning("razorpay_refund_failed", status_code=resp.status_code)
            raise ServiceUnavailableError(
                "Payment gateway rejected refund request.",
                code="PAYMENT_GATEWAY_REFUND_ERROR",
            )
        body = resp.json()
        return GatewayRefundResult(
            provider=self.provider_name,
            refund_id=str(body["id"]),
            amount_minor=int(body.get("amount", amount_minor)),
            status=str(body.get("status", "processing")),
            sandbox=False,
        )

    async def create_payout(
        self,
        *,
        reference_id: str,
        amount_minor: int,
        currency: str,
        narration: str,
    ) -> GatewayPayoutResult:
        """Execute a freelancer disbursement through Razorpay Route / Payouts."""
        if not self.is_configured:
            if self._settings.environment not in {"development", "testing"}:
                raise ServiceUnavailableError(
                    "Razorpay credentials are required outside development/testing.",
                    code="RAZORPAY_NOT_CONFIGURED",
                )
            return GatewayPayoutResult(
                provider=self.provider_name,
                payout_id=f"pout_sbx_{uuid.uuid4().hex[:14]}",
                amount_minor=amount_minor,
                status="processed",
                sandbox=True,
            )

        try:
            async with httpx.AsyncClient(
                base_url=self._settings.razorpay_base_url,
                timeout=self._settings.razorpay_timeout_seconds,
                transport=self._transport,
            ) as client:
                resp = await client.post(
                    "/payouts",
                    auth=(self._settings.razorpay_key_id, self._settings.razorpay_key_secret),
                    json={
                        "amount": amount_minor,
                        "currency": currency,
                        "mode": "IMPS",
                        "purpose": "payout",
                        "reference_id": reference_id[:40],
                        "narration": narration[:30],
                    },
                )
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            logger.warning("razorpay_payout_timeout", reference_id=reference_id)
            raise ServiceUnavailableError(
                "Payment gateway timed out while initiating payout.",
                code="PAYMENT_GATEWAY_TIMEOUT",
            ) from exc

        if resp.status_code >= 400:
            logger.warning("razorpay_payout_failed", status_code=resp.status_code)
            raise ServiceUnavailableError(
                "Payment gateway rejected payout request.",
                code="PAYMENT_GATEWAY_PAYOUT_ERROR",
            )
        body = resp.json()
        return GatewayPayoutResult(
            provider=self.provider_name,
            payout_id=str(body["id"]),
            amount_minor=int(body.get("amount", amount_minor)),
            status=str(body.get("status", "processing")),
            sandbox=False,
        )

    def sign_checkout_payload(self, *, order_id: str, payment_id: str) -> str:
        """Compute HMAC-SHA256 Razorpay payment signature (used for sandbox tests/helpers)."""
        secret = self._effective_key_secret().encode()
        message = f"{order_id}|{payment_id}".encode()
        return hmac.new(secret, message, hashlib.sha256).hexdigest()

    def sign_webhook_body(self, raw_body: bytes) -> str:
        """Compute HMAC-SHA256 Razorpay webhook signature for sandbox testing."""
        secret = self._effective_webhook_secret().encode()
        return hmac.new(secret, raw_body, hashlib.sha256).hexdigest()


RazorpayClient = RazorpayAdapter
