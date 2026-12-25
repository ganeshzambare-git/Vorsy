"""Cashfree Marketplace payment gateway adapter implementing PaymentGatewayAdapter."""

import base64
import hashlib
import hmac
import time
import uuid
from decimal import Decimal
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


class CashfreeMarketplaceAdapter(PaymentGatewayAdapter):
    """Async Cashfree Marketplace adapter with PG v2023-08-01 APIs and webhook verification."""

    provider_name = "cashfree"

    def __init__(self, settings: Settings, *, transport: httpx.AsyncBaseTransport | None = None):
        self._settings = settings
        self._transport = transport

    @property
    def is_configured(self) -> bool:
        """Return True when Cashfree App ID and Secret Key are configured."""
        return bool(self._settings.cashfree_app_id and self._settings.cashfree_secret_key)

    def _effective_webhook_secret(self) -> str:
        if self._settings.cashfree_webhook_secret:
            return self._settings.cashfree_webhook_secret
        if self._settings.cashfree_secret_key:
            return self._settings.cashfree_secret_key
        if self._settings.environment in {"development", "testing"}:
            return hmac.new(
                self._settings.secret_key.encode(),
                b"vorksy-cashfree-webhook-sandbox",
                hashlib.sha256,
            ).hexdigest()
        raise ServiceUnavailableError(
            "Cashfree webhook secret is not configured in this environment.",
            code="CASHFREE_WEBHOOK_NOT_CONFIGURED",
        )

    def _auth_headers(self, idempotency_key: str | None = None) -> dict[str, str]:
        headers = {
            "x-client-id": self._settings.cashfree_app_id,
            "x-client-secret": self._settings.cashfree_secret_key,
            "x-api-version": self._settings.cashfree_api_version,
            "Content-Type": "application/json",
        }
        if idempotency_key:
            headers["x-idempotency-key"] = idempotency_key
        return headers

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
        """Create a Cashfree order using exact Decimal major currency formatting."""
        if not self.is_configured:
            if self._settings.environment not in {"development", "testing"}:
                raise ServiceUnavailableError(
                    "Cashfree credentials are required outside development/testing.",
                    code="CASHFREE_NOT_CONFIGURED",
                )
            order_id = f"cf_ord_sbx_{uuid.uuid4().hex[:14]}"
            session_id = f"cf_sess_sbx_{uuid.uuid4().hex[:18]}"
            logger.info(
                "cashfree_order_sandbox",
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
                key_id="cf_test_sandbox",
                sandbox=True,
                payment_session_id=session_id,
            )

        amount_major = float(Decimal(amount_minor) / Decimal(100))
        payload: dict[str, Any] = {
            "order_id": receipt[:45],
            "order_amount": round(amount_major, 2),
            "order_currency": currency,
            "customer_details": {
                "customer_id": (notes or {}).get("payer_user_id", receipt[:32]),
                "customer_phone": (notes or {}).get("customer_phone", "9999999999"),
            },
            "order_note": (notes or {}).get("contract_id", ""),
        }
        try:
            async with httpx.AsyncClient(
                base_url=self._settings.cashfree_base_url,
                timeout=self._settings.cashfree_timeout_seconds,
                transport=self._transport,
            ) as client:
                resp = await client.post(
                    "/orders",
                    headers=self._auth_headers(idempotency_key=idempotency_key),
                    json=payload,
                )
        except httpx.TimeoutException as exc:
            logger.warning("cashfree_order_timeout", receipt=receipt)
            raise ServiceUnavailableError(
                "Cashfree timed out while initializing order.",
                code="PAYMENT_GATEWAY_TIMEOUT",
            ) from exc
        except httpx.TransportError as exc:
            logger.warning("cashfree_order_transport_error", receipt=receipt)
            raise ServiceUnavailableError(
                "Cashfree transport error while initializing order.",
                code="PAYMENT_GATEWAY_ERROR",
            ) from exc

        if resp.status_code >= 400:
            logger.warning("cashfree_order_failed", status_code=resp.status_code)
            raise ServiceUnavailableError(
                "Cashfree rejected order creation request.",
                code="PAYMENT_GATEWAY_ERROR",
            )
        body = resp.json()
        return GatewayOrderResult(
            provider=self.provider_name,
            order_id=str(body.get("order_id") or body.get("cf_order_id")),
            amount_minor=amount_minor,
            currency=str(body.get("order_currency", currency)),
            key_id=self._settings.cashfree_app_id,
            sandbox=False,
            payment_session_id=body.get("payment_session_id"),
        )

    async def get_payment_status(
        self,
        *,
        order_id: str,
        payment_id: str | None = None,
    ) -> GatewayPaymentStatusResult:
        """Query Cashfree GET /orders/{order_id} for authoritative order state."""
        if not self.is_configured:
            if self._settings.environment not in {"development", "testing"}:
                raise ServiceUnavailableError(
                    "Cashfree credentials are required outside development/testing.",
                    code="CASHFREE_NOT_CONFIGURED",
                )
            return GatewayPaymentStatusResult(
                provider=self.provider_name,
                order_id=order_id,
                payment_id=payment_id,
                status="pending",
                amount_minor=None,
                currency="INR",
                sandbox=True,
                raw_status="ACTIVE",
            )

        try:
            async with httpx.AsyncClient(
                base_url=self._settings.cashfree_base_url,
                timeout=self._settings.cashfree_timeout_seconds,
                transport=self._transport,
            ) as client:
                resp = await client.get(
                    f"/orders/{order_id}",
                    headers=self._auth_headers(),
                )
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            logger.warning("cashfree_status_lookup_error", order_id=order_id)
            raise ServiceUnavailableError(
                "Unable to reconcile Cashfree order status.",
                code="PAYMENT_GATEWAY_TIMEOUT",
            ) from exc

        if resp.status_code >= 400:
            raise ServiceUnavailableError(
                "Cashfree rejected order status lookup.",
                code="PAYMENT_GATEWAY_ERROR",
            )
        body = resp.json()
        raw_status = str(body.get("order_status", "ACTIVE")).upper()
        status_map = {
            "PAID": "captured",
            "ACTIVE": "initiated",
            "EXPIRED": "failed",
            "TERMINATED": "failed",
            "FAILED": "failed",
        }
        return GatewayPaymentStatusResult(
            provider=self.provider_name,
            order_id=order_id,
            payment_id=payment_id,
            status=status_map.get(raw_status, "pending"),
            amount_minor=(
                int(Decimal(str(body["order_amount"])) * 100)
                if body.get("order_amount") is not None
                else None
            ),
            currency=str(body.get("order_currency", "INR")),
            sandbox=False,
            raw_status=raw_status,
        )

    def sign_webhook_body(self, *, raw_body: bytes, timestamp: str) -> str:
        """Compute Cashfree base64(HMAC-SHA256(timestamp + raw_body, secret)) signature."""
        secret = self._effective_webhook_secret().encode("utf-8")
        message = timestamp.encode("utf-8") + raw_body
        digest = hmac.new(secret, message, hashlib.sha256).digest()
        return base64.b64encode(digest).decode("ascii")

    def verify_webhook_signature(
        self,
        *,
        raw_body: bytes,
        headers: dict[str, str],
        max_timestamp_skew_seconds: int = 300,
    ) -> bool:
        """Verify Cashfree x-webhook-signature + x-webhook-timestamp with replay protection."""
        norm = self._normalize_headers(headers)
        signature = norm.get("x-webhook-signature", "").strip()
        timestamp = norm.get("x-webhook-timestamp", "").strip()
        if not signature or not timestamp:
            return False

        # Validate timestamp replay window (supports epoch seconds or milliseconds)
        try:
            ts_val = int(timestamp)
            if ts_val > 10_000_000_000:
                ts_val = ts_val // 1000
            if abs(int(time.time()) - ts_val) > max_timestamp_skew_seconds:
                logger.warning("cashfree_webhook_timestamp_expired", timestamp=timestamp)
                return False
        except ValueError:
            return False

        expected = self.sign_webhook_body(raw_body=raw_body, timestamp=timestamp)
        return hmac.compare_digest(expected, signature)

    def parse_webhook_event(
        self,
        *,
        payload: dict[str, Any],
        headers: dict[str, str],
    ) -> GatewayWebhookEvent:
        """Normalize Cashfree webhook JSON into GatewayWebhookEvent."""
        norm = self._normalize_headers(headers)
        event_type = str(payload.get("type") or "").strip()
        data = payload.get("data", {}) if isinstance(payload.get("data"), dict) else {}
        order_obj = data.get("order", {}) if isinstance(data.get("order"), dict) else {}
        payment_obj = data.get("payment", {}) if isinstance(data.get("payment"), dict) else {}
        refund_obj = data.get("refund", {}) if isinstance(data.get("refund"), dict) else {}

        gateway_order_id = order_obj.get("order_id") or refund_obj.get("order_id")
        gateway_payment_id = payment_obj.get("cf_payment_id") or refund_obj.get("cf_payment_id")
        gateway_refund_id = refund_obj.get("cf_refund_id") or refund_obj.get("refund_id")
        ts = norm.get("x-webhook-timestamp") or payload.get("event_time") or ""
        raw_id = payload.get("event_id") or payload.get("id")
        ref_part = gateway_payment_id or gateway_refund_id or gateway_order_id
        event_id = str(raw_id) if raw_id else f"cf:{event_type}:{ref_part}:{ts}"
        status = str(
            payment_obj.get("payment_status") or refund_obj.get("refund_status") or ""
        ) or None
        raw_amt = (
            payment_obj.get("payment_amount")
            or refund_obj.get("refund_amount")
            or order_obj.get("order_amount")
        )
        amount_minor = (
            int((Decimal(str(raw_amt)) * Decimal(100)).to_integral_value())
            if raw_amt is not None
            else None
        )
        raw_curr = (
            payment_obj.get("payment_currency")
            or refund_obj.get("refund_currency")
            or order_obj.get("order_currency")
        )
        currency = str(raw_curr).upper() if raw_curr else None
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
        """Issue a Cashfree full or partial order refund."""
        del notes
        if not self.is_configured:
            if self._settings.environment not in {"development", "testing"}:
                raise ServiceUnavailableError(
                    "Cashfree credentials are required outside development/testing.",
                    code="CASHFREE_NOT_CONFIGURED",
                )
            return GatewayRefundResult(
                provider=self.provider_name,
                refund_id=f"cf_rfnd_sbx_{uuid.uuid4().hex[:14]}",
                amount_minor=amount_minor,
                status="processing",
                sandbox=True,
            )

        target_order_id = order_id or gateway_payment_id
        refund_amount = float(Decimal(amount_minor) / Decimal(100))
        payload = {
            "refund_amount": round(refund_amount, 2),
            "refund_id": (refund_idempotency_key or f"rfnd_{uuid.uuid4().hex[:16]}")[:40],
        }
        try:
            async with httpx.AsyncClient(
                base_url=self._settings.cashfree_base_url,
                timeout=self._settings.cashfree_timeout_seconds,
                transport=self._transport,
            ) as client:
                resp = await client.post(
                    f"/orders/{target_order_id}/refunds",
                    headers=self._auth_headers(idempotency_key=refund_idempotency_key),
                    json=payload,
                )
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            logger.warning("cashfree_refund_timeout", order_id=target_order_id)
            raise ServiceUnavailableError(
                "Cashfree timed out while creating refund.",
                code="PAYMENT_GATEWAY_TIMEOUT",
            ) from exc

        if resp.status_code >= 400:
            logger.warning("cashfree_refund_failed", status_code=resp.status_code)
            raise ServiceUnavailableError(
                "Cashfree rejected refund request.",
                code="PAYMENT_GATEWAY_REFUND_ERROR",
            )
        body = resp.json()
        return GatewayRefundResult(
            provider=self.provider_name,
            refund_id=str(body.get("cf_refund_id") or body.get("refund_id")),
            amount_minor=amount_minor,
            status=str(body.get("refund_status", "processing")).lower(),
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
        """Execute a Cashfree Marketplace/Payout transfer."""
        del currency, narration
        if not self.is_configured:
            if self._settings.environment not in {"development", "testing"}:
                raise ServiceUnavailableError(
                    "Cashfree credentials are required outside development/testing.",
                    code="CASHFREE_NOT_CONFIGURED",
                )
            return GatewayPayoutResult(
                provider=self.provider_name,
                payout_id=f"cf_pout_sbx_{uuid.uuid4().hex[:14]}",
                amount_minor=amount_minor,
                status="processed",
                sandbox=True,
            )

        amount_major = float(Decimal(amount_minor) / Decimal(100))
        try:
            async with httpx.AsyncClient(
                base_url=self._settings.cashfree_base_url,
                timeout=self._settings.cashfree_timeout_seconds,
                transport=self._transport,
            ) as client:
                resp = await client.post(
                    "/payouts/transfers",
                    headers=self._auth_headers(idempotency_key=reference_id[:40]),
                    json={
                        "transfer_id": reference_id[:40],
                        "transfer_amount": round(amount_major, 2),
                        "transfer_mode": "imps",
                    },
                )
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            logger.warning("cashfree_payout_timeout", reference_id=reference_id)
            raise ServiceUnavailableError(
                "Cashfree timed out while initiating payout.",
                code="PAYMENT_GATEWAY_TIMEOUT",
            ) from exc

        if resp.status_code >= 400:
            raise ServiceUnavailableError(
                "Cashfree rejected payout transfer request.",
                code="PAYMENT_GATEWAY_PAYOUT_ERROR",
            )
        body = resp.json()
        return GatewayPayoutResult(
            provider=self.provider_name,
            payout_id=str(body.get("cf_transfer_id") or reference_id),
            amount_minor=amount_minor,
            status=str(body.get("status", "processing")).lower(),
            sandbox=False,
        )
