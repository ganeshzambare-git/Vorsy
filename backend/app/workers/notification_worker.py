"""Celery background worker for event-driven transactional notifications with retries."""

import asyncio
import html
from typing import Any

import structlog

from app.core.config import Settings, get_settings
from app.integrations.ses_client import EmailDeliveryReceipt, SesClient
from app.workers.celery_app import celery_app

logger = structlog.get_logger(__name__)


async def deliver_notification_email(
    *,
    to_email: str,
    title: str,
    body: str,
    action_url: str | None = None,
    settings: Settings | None = None,
    ses_client: SesClient | None = None,
) -> EmailDeliveryReceipt:
    """Send HTML-escaped notification email through Amazon SES (or stub receipt in local dev)."""
    cfg = settings or get_settings()
    client = ses_client or SesClient(cfg)

    if (
        ses_client is None
        and not cfg.aws_access_key_id
        and cfg.environment in {"development", "testing"}
    ):
        logger.info("notification_email_local_skipped", title=title[:60])
        return EmailDeliveryReceipt(provider="ses_sandbox", message_id=None, accepted=False)

    safe_title = html.escape(title)
    safe_body = html.escape(body)
    link_block = (
        f'<p><a href="{html.escape(cfg.frontend_origin + action_url)}">Open in VORKSY</a></p>'
        if action_url and action_url.startswith("/")
        else ""
    )
    html_body = (
        "<html><body>"
        f"<h2>{safe_title}</h2>"
        f"<p>{safe_body}</p>"
        f"{link_block}"
        "<p style='color:#475569;font-size:12px;'>VORKSY Notification Service</p>"
        "</body></html>"
    )
    text_body = f"{title}\n\n{body}"
    return await client._send_email(
        to_email=to_email,
        subject=f"VORKSY: {title[:120]}",
        text_body=text_body,
        html_body=html_body,
        template_type="marketplace_notification",
    )


@celery_app.task(  # type: ignore[untyped-decorator]
    name="vorksy.notifications.dispatch_email",
    bind=True,
    autoretry_for=(Exception,),
    retry_backoff=True,
    retry_jitter=True,
    max_retries=3,
)
def dispatch_notification_task(
    _self: Any,
    *,
    user_id: str,
    to_email: str,
    title: str,
    body: str,
    action_url: str | None = None,
) -> dict[str, Any]:
    """Celery task delivering transactional notification email with exponential backoff."""
    receipt = asyncio.run(
        deliver_notification_email(
            to_email=to_email,
            title=title,
            body=body,
            action_url=action_url,
        )
    )
    logger.info(
        "notification_task_completed",
        user_id=user_id,
        provider=receipt.provider,
        accepted=receipt.accepted,
    )
    return {
        "user_id": user_id,
        "provider": receipt.provider,
        "accepted": receipt.accepted,
        "message_id": receipt.message_id,
    }
