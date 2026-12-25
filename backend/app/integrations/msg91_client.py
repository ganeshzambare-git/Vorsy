"""MSG91 SMS OTP delivery adapter with DLT template support and safe structured logging."""

from dataclasses import dataclass
from typing import Protocol

import httpx

from app.core.config import Settings
from app.core.logging import get_logger
from app.exceptions import ServiceUnavailableError

logger = get_logger(__name__)


def _mask_phone(phone_e164: str) -> str:
    digits = phone_e164.strip()
    if len(digits) <= 4:
        return "****"
    return f"****{digits[-4:]}"


@dataclass(frozen=True)
class SmsDeliveryReceipt:
    """Result returned by an SMS provider adapter."""

    provider: str
    message_id: str | None
    accepted: bool


class SmsProvider(Protocol):
    """Protocol implemented by SMS OTP delivery adapters."""

    async def send_otp_sms(
        self,
        *,
        phone_e164: str,
        otp_code: str,
        purpose: str,
    ) -> SmsDeliveryReceipt:
        """Deliver a 6-digit OTP SMS using the configured DLT template."""
        ...


class Msg91Client:
    """Async MSG91 Flow API client supporting DLT templates and safe error handling."""

    def __init__(
        self,
        settings: Settings,
        *,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self._settings = settings
        self._http_client = http_client

    async def send_otp_sms(
        self,
        *,
        phone_e164: str,
        otp_code: str,
        purpose: str,
    ) -> SmsDeliveryReceipt:
        """Send an OTP SMS via MSG91 without logging credentials or OTP codes."""
        masked = _mask_phone(phone_e164)
        auth_key = self._settings.msg91_auth_key.strip()
        template_id = self._settings.msg91_dlt_template_id.strip()

        if not auth_key or not template_id:
            if self._settings.environment in {"development", "testing"}:
                logger.info(
                    "msg91_sandbox_skipped",
                    purpose=purpose,
                    phone=masked,
                )
                return SmsDeliveryReceipt(
                    provider="msg91_unconfigured",
                    message_id=None,
                    accepted=False,
                )
            logger.error(
                "msg91_credentials_missing",
                purpose=purpose,
                phone=masked,
            )
            raise ServiceUnavailableError(
                "SMS verification service is temporarily unavailable.",
                code="SMS_PROVIDER_UNAVAILABLE",
            )

        url = f"{self._settings.msg91_base_url.rstrip('/')}/flow"
        payload = {
            "template_id": template_id,
            "sender": self._settings.msg91_sender_id,
            "short_url": "0",
            "recipients": [
                {
                    "mobiles": phone_e164.lstrip("+"),
                    "var1": otp_code,
                    "purpose": purpose,
                }
            ],
        }
        headers = {
            "authkey": auth_key,
            "Content-Type": "application/json",
            "Accept": "application/json",
        }

        try:
            if self._http_client is not None:
                response = await self._http_client.post(
                    url,
                    json=payload,
                    headers=headers,
                    timeout=self._settings.msg91_timeout_seconds,
                )
            else:
                async with httpx.AsyncClient(
                    timeout=self._settings.msg91_timeout_seconds
                ) as client:
                    response = await client.post(url, json=payload, headers=headers)
        except httpx.TimeoutException as exc:
            logger.warning(
                "msg91_request_timeout",
                purpose=purpose,
                phone=masked,
            )
            raise ServiceUnavailableError(
                "SMS verification service timed out. Please try again shortly.",
                code="SMS_PROVIDER_TIMEOUT",
            ) from exc
        except httpx.HTTPError as exc:
            logger.warning(
                "msg91_transport_error",
                purpose=purpose,
                phone=masked,
            )
            raise ServiceUnavailableError(
                "SMS verification service is temporarily unreachable.",
                code="SMS_PROVIDER_UNAVAILABLE",
            ) from exc

        if response.status_code == 429:
            logger.warning(
                "msg91_rate_limited",
                purpose=purpose,
                phone=masked,
                status_code=response.status_code,
            )
            raise ServiceUnavailableError(
                "SMS delivery is temporarily throttled. Please try again in a moment.",
                code="SMS_PROVIDER_RATE_LIMITED",
            )

        if response.status_code >= 400:
            logger.warning(
                "msg91_delivery_rejected",
                purpose=purpose,
                phone=masked,
                status_code=response.status_code,
            )
            raise ServiceUnavailableError(
                "Unable to send verification SMS right now. Please try again.",
                code="SMS_PROVIDER_ERROR",
            )

        provider_ref: str | None = None
        try:
            body = response.json()
            if isinstance(body, dict):
                if body.get("type") == "error":
                    logger.warning(
                        "msg91_api_error_response",
                        purpose=purpose,
                        phone=masked,
                    )
                    raise ServiceUnavailableError(
                        "Unable to send verification SMS right now. Please try again.",
                        code="SMS_PROVIDER_ERROR",
                    )
                req_id = body.get("request_id") or body.get("message")
                if isinstance(req_id, str):
                    provider_ref = req_id
        except ValueError:
            provider_ref = None

        logger.info(
            "msg91_otp_dispatched",
            purpose=purpose,
            phone=masked,
            provider_ref=provider_ref,
        )
        return SmsDeliveryReceipt(
            provider="msg91",
            message_id=provider_ref,
            accepted=True,
        )
