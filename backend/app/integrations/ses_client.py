"""Amazon SES transactional email adapter with safe HTML escaping and structured logging."""

import asyncio
import html
from dataclasses import dataclass
from typing import Any, Protocol

import boto3
from botocore.config import Config as BotoConfig
from botocore.exceptions import BotoCoreError, ClientError, NoCredentialsError

from app.core.config import Settings
from app.core.logging import get_logger
from app.exceptions import ServiceUnavailableError

logger = get_logger(__name__)


def _mask_email(email: str) -> str:
    cleaned = email.strip().lower()
    if "@" not in cleaned:
        return "***"
    local, domain = cleaned.split("@", 1)
    prefix = local[:2] if len(local) >= 2 else local[:1]
    return f"{prefix}***@{domain}"


@dataclass(frozen=True)
class EmailDeliveryReceipt:
    """Result returned by an email provider adapter."""

    provider: str
    message_id: str | None
    accepted: bool


class EmailProvider(Protocol):
    """Protocol implemented by transactional email adapters."""

    async def send_registration_verification_email(
        self,
        *,
        to_email: str,
        full_name: str,
        otp_code: str,
        expires_minutes: int = 5,
    ) -> EmailDeliveryReceipt:
        """Send registration/email verification OTP email."""
        ...

    async def send_password_reset_email(
        self,
        *,
        to_email: str,
        otp_code: str,
        expires_minutes: int = 5,
    ) -> EmailDeliveryReceipt:
        """Send password recovery OTP email."""
        ...

    async def send_security_alert_email(
        self,
        *,
        to_email: str,
        event_summary: str,
        ip_address: str | None = None,
    ) -> EmailDeliveryReceipt:
        """Send security alert notification email."""
        ...


class SesClient:
    """Amazon SES v1 send_email client wrapped cleanly for async FastAPI execution."""

    def __init__(
        self,
        settings: Settings,
        *,
        boto_ses_client: Any | None = None,
    ) -> None:
        self._settings = settings
        self._boto_client = boto_ses_client

    def _get_client(self) -> Any:
        if self._boto_client is not None:
            return self._boto_client
        boto_cfg = BotoConfig(
            region_name=self._settings.aws_region,
            connect_timeout=self._settings.ses_timeout_seconds,
            read_timeout=self._settings.ses_timeout_seconds,
            retries={"max_attempts": 2, "mode": "standard"},
        )
        client_kwargs: dict[str, Any] = {
            "region_name": self._settings.aws_region,
            "config": boto_cfg,
        }
        if self._settings.aws_access_key_id and self._settings.aws_secret_access_key:
            client_kwargs["aws_access_key_id"] = self._settings.aws_access_key_id
            client_kwargs["aws_secret_access_key"] = self._settings.aws_secret_access_key
            if self._settings.aws_session_token:
                client_kwargs["aws_session_token"] = self._settings.aws_session_token
        return boto3.client("ses", **client_kwargs)

    async def _send_email(
        self,
        *,
        to_email: str,
        subject: str,
        text_body: str,
        html_body: str,
        template_type: str,
    ) -> EmailDeliveryReceipt:
        masked = _mask_email(to_email)
        kwargs: dict[str, Any] = {
            "Source": self._settings.ses_sender_email,
            "Destination": {"ToAddresses": [to_email.strip()]},
            "Message": {
                "Subject": {"Data": subject, "Charset": "UTF-8"},
                "Body": {
                    "Text": {"Data": text_body, "Charset": "UTF-8"},
                    "Html": {"Data": html_body, "Charset": "UTF-8"},
                },
            },
        }
        if self._settings.ses_configuration_set:
            kwargs["ConfigurationSetName"] = self._settings.ses_configuration_set

        try:
            client = self._get_client()
            response: dict[str, Any] = await asyncio.to_thread(client.send_email, **kwargs)
        except NoCredentialsError as exc:
            if self._settings.environment in {"development", "testing"}:
                logger.info(
                    "ses_sandbox_skipped_no_credentials",
                    template_type=template_type,
                    recipient=masked,
                )
                return EmailDeliveryReceipt(
                    provider="ses_unconfigured",
                    message_id=None,
                    accepted=False,
                )
            logger.error(
                "ses_credentials_missing",
                template_type=template_type,
                recipient=masked,
            )
            raise ServiceUnavailableError(
                "Email delivery service is temporarily unavailable.",
                code="EMAIL_PROVIDER_UNAVAILABLE",
            ) from exc
        except ClientError as exc:
            error_info = exc.response.get("Error", {}) if isinstance(exc.response, dict) else {}
            error_code = str(error_info.get("Code", "ClientError"))
            logger.warning(
                "ses_client_error",
                template_type=template_type,
                recipient=masked,
                ses_error_code=error_code,
            )
            if error_code in {"Throttling", "LimitExceededException"}:
                raise ServiceUnavailableError(
                    "Email delivery is temporarily throttled. Please try again shortly.",
                    code="EMAIL_PROVIDER_RATE_LIMITED",
                ) from exc
            if error_code in {"MessageRejected", "MailFromDomainNotVerifiedException"}:
                raise ServiceUnavailableError(
                    "Unable to deliver email to this address right now.",
                    code="EMAIL_PROVIDER_REJECTED",
                ) from exc
            raise ServiceUnavailableError(
                "Email delivery service is temporarily unavailable.",
                code="EMAIL_PROVIDER_ERROR",
            ) from exc
        except BotoCoreError as exc:
            logger.warning(
                "ses_transport_error",
                template_type=template_type,
                recipient=masked,
            )
            raise ServiceUnavailableError(
                "Email delivery service is temporarily unreachable.",
                code="EMAIL_PROVIDER_UNAVAILABLE",
            ) from exc

        message_id = response.get("MessageId") if isinstance(response, dict) else None
        logger.info(
            "ses_email_dispatched",
            template_type=template_type,
            recipient=masked,
            message_id=message_id,
        )
        return EmailDeliveryReceipt(
            provider="ses",
            message_id=str(message_id) if message_id else None,
            accepted=True,
        )

    async def send_registration_verification_email(
        self,
        *,
        to_email: str,
        full_name: str,
        otp_code: str,
        expires_minutes: int = 5,
    ) -> EmailDeliveryReceipt:
        """Send an email verification code for account onboarding."""
        safe_name = html.escape(full_name.strip() or "there")
        safe_code = html.escape(otp_code)
        subject = "Verify your VORKSY email address"
        text_body = (
            f"Hi {full_name.strip() or 'there'},\n\n"
            f"Your VORKSY verification code is {otp_code}. "
            f"It expires in {expires_minutes} minutes.\n\n"
            "If you did not request this, you can safely ignore this message."
        )
        html_body = (
            f"<p>Hi {safe_name},</p>"
            f"<p>Your VORKSY verification code is <strong>{safe_code}</strong>.</p>"
            f"<p>This code expires in {expires_minutes} minutes.</p>"
        )
        return await self._send_email(
            to_email=to_email,
            subject=subject,
            text_body=text_body,
            html_body=html_body,
            template_type="registration_verification",
        )

    async def send_password_reset_email(
        self,
        *,
        to_email: str,
        otp_code: str,
        expires_minutes: int = 5,
    ) -> EmailDeliveryReceipt:
        """Send a password recovery verification code."""
        safe_code = html.escape(otp_code)
        subject = "VORKSY Password Recovery Code"
        text_body = (
            f"Your VORKSY password recovery code is {otp_code}. "
            f"It expires in {expires_minutes} minutes.\n\n"
            "If you did not initiate a password reset, please secure your account."
        )
        html_body = (
            "<p>Use the code below to reset your VORKSY password:</p>"
            f"<p><strong>{safe_code}</strong></p>"
            f"<p>This code expires in {expires_minutes} minutes.</p>"
        )
        return await self._send_email(
            to_email=to_email,
            subject=subject,
            text_body=text_body,
            html_body=html_body,
            template_type="password_reset",
        )

    async def send_security_alert_email(
        self,
        *,
        to_email: str,
        event_summary: str,
        ip_address: str | None = None,
    ) -> EmailDeliveryReceipt:
        """Notify the account holder of a security-sensitive change."""
        safe_summary = html.escape(event_summary)
        safe_ip = html.escape(ip_address or "unknown")
        subject = "VORKSY Security Alert"
        text_body = (
            f"Security activity detected on your VORKSY account: {event_summary}\n"
            f"Source IP: {ip_address or 'unknown'}\n\n"
            "If this was not you, reset your password immediately and contact support."
        )
        html_body = (
            "<p>Security activity detected on your VORKSY account:</p>"
            f"<p><strong>{safe_summary}</strong></p>"
            f"<p>Source IP: <code>{safe_ip}</code></p>"
        )
        return await self._send_email(
            to_email=to_email,
            subject=subject,
            text_body=text_body,
            html_body=html_body,
            template_type="security_alert",
        )
