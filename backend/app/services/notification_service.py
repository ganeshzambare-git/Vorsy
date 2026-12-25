"""Notification write helper & user notification inbox service."""

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, insert, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import NotFoundError
from app.models.identity import User
from app.models.privacy_notifications import Notification
from app.schemas.finance import NotificationListResponse, NotificationResponse
from app.services.profile_service import set_actor_rls


async def record_notification(
    session: AsyncSession,
    *,
    user_id: uuid.UUID,
    category: str,
    title: str,
    body: str,
    action_url: str | None = None,
    metadata: dict[str, Any] | None = None,
    idempotency_key: str | None = None,
) -> None:
    """Insert notification without RETURNING or SELECT RLS conflict checks."""
    values = {
        "user_id": user_id,
        "idempotency_key": idempotency_key[:128] if idempotency_key else None,
        "category": category,
        "title": title[:160],
        "body": body,
        "action_url": action_url,
        "metadata_json": metadata or {},
    }
    if not idempotency_key:
        await session.execute(insert(Notification).values(**values))
        return

    # Use SAVEPOINT instead of PostgreSQL ON CONFLICT DO NOTHING so cross-user writes
    # satisfy notifications_workflow_insert without triggering notifications_owner_select RLS.
    try:
        async with session.begin_nested():
            await session.execute(insert(Notification).values(**values))
    except IntegrityError:
        pass


class NotificationService:
    """Owner-scoped inbox retrieval and read-state transitions."""

    async def list_my_notifications(
        self, session: AsyncSession, *, user: User
    ) -> NotificationListResponse:
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        rows = (
            (
                await session.execute(
                    select(Notification)
                    .where(Notification.user_id == user.id)
                    .order_by(Notification.created_at.desc())
                    .limit(50)
                )
            )
            .scalars()
            .all()
        )
        unread = int(
            (
                await session.execute(
                    select(func.count(Notification.id)).where(
                        Notification.user_id == user.id,
                        Notification.is_read.is_(False),
                    )
                )
            ).scalar_one()
        )
        return NotificationListResponse(
            items=[
                NotificationResponse(
                    id=n.id,
                    category=n.category,
                    title=n.title,
                    body=n.body,
                    action_url=n.action_url,
                    is_read=n.is_read,
                    read_at=n.read_at,
                    created_at=n.created_at,
                )
                for n in rows
            ],
            unread_count=unread,
        )

    async def mark_read(
        self, session: AsyncSession, *, notification_id: uuid.UUID, user: User
    ) -> NotificationResponse:
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        row = (
            await session.execute(
                select(Notification).where(
                    Notification.id == notification_id,
                    Notification.user_id == user.id,
                )
            )
        ).scalar_one_or_none()
        if row is None:
            raise NotFoundError("Notification not found.", code="NOTIFICATION_NOT_FOUND")
        if not row.is_read:
            row.is_read = True
            row.read_at = datetime.now(UTC)
            await session.flush()
        await session.refresh(row)
        out = NotificationResponse(
            id=row.id,
            category=row.category,
            title=row.title,
            body=row.body,
            action_url=row.action_url,
            is_read=row.is_read,
            read_at=row.read_at,
            created_at=row.created_at,
        )
        await session.commit()
        return out

    async def mark_all_read(self, session: AsyncSession, *, user: User) -> int:
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        rows = (
            (
                await session.execute(
                    select(Notification).where(
                        Notification.user_id == user.id,
                        Notification.is_read.is_(False),
                    )
                )
            )
            .scalars()
            .all()
        )
        now = datetime.now(UTC)
        for row in rows:
            row.is_read = True
            row.read_at = now
        await session.commit()
        return len(rows)
