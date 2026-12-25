"""Authenticated user notification inbox endpoints."""

import uuid

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.csrf import validate_origin_and_csrf
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_current_principal,
    get_runtime_settings,
)
from app.schemas.finance import NotificationListResponse, NotificationResponse
from app.services.notification_service import NotificationService

router = APIRouter(prefix="/notifications", tags=["notifications"])
_notification_svc = NotificationService()


@router.get("", response_model=NotificationListResponse, status_code=status.HTTP_200_OK)
async def list_notifications(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> NotificationListResponse:
    """List owner-scoped notifications and unread count."""
    return await _notification_svc.list_my_notifications(db_session, user=principal.user)


@router.post(
    "/{notification_id}/read",
    response_model=NotificationResponse,
    status_code=status.HTTP_200_OK,
)
async def mark_notification_read(
    notification_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> NotificationResponse:
    """Mark one notification read."""
    validate_origin_and_csrf(request, get_runtime_settings(request))
    return await _notification_svc.mark_read(
        db_session, notification_id=notification_id, user=principal.user
    )


@router.post("/read-all", status_code=status.HTTP_200_OK)
async def mark_all_notifications_read(
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> dict[str, int]:
    """Mark all unread notifications for the authenticated user as read."""
    validate_origin_and_csrf(request, get_runtime_settings(request))
    updated = await _notification_svc.mark_all_read(db_session, user=principal.user)
    return {"marked_read": updated}
