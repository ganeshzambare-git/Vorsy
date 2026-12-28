"""Admin Centralized Watermark Configuration, Preview & Reprocessing endpoints."""

import uuid

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.csrf import validate_origin_and_csrf
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_runtime_settings,
    require_permission,
)
from app.schemas.products import (
    ReprocessRequest,
    ReprocessResponse,
    WatermarkConfigCreate,
    WatermarkConfigResponse,
    WatermarkConfigUpdate,
    WatermarkPreviewRequest,
    WatermarkPreviewResponse,
)
from app.services.storage_service import ObjectStorageBackend, S3ObjectStorageBackend
from app.services.watermark_config_service import WatermarkConfigService

router = APIRouter(prefix="/admin/watermarks", tags=["admin-watermarks"])
_service = WatermarkConfigService()


def _get_storage(request: Request, settings: Settings) -> ObjectStorageBackend:
    override = getattr(request.app.state, "storage_backend", None)
    if override is not None:
        return override  # type: ignore[no-any-return]
    return S3ObjectStorageBackend(settings)


def _request_meta(request: Request) -> tuple[str | None, str]:
    req_id = getattr(request.state, "request_id", None)
    ip = request.client.host if request.client else "127.0.0.1"
    return req_id, ip


@router.get(
    "/configs",
    response_model=list[WatermarkConfigResponse],
    status_code=status.HTTP_200_OK,
)
async def list_watermark_configs(
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.watermarks.read")),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[WatermarkConfigResponse]:
    """List all watermark configurations."""
    return await _service.list_configs(db_session, admin_user=principal.user)


@router.post(
    "/configs",
    response_model=WatermarkConfigResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_watermark_config(
    payload: WatermarkConfigCreate,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.watermarks.create")),
    db_session: AsyncSession = Depends(get_db_session),
) -> WatermarkConfigResponse:
    """Create a watermark configuration."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _service.create_config(
        db_session,
        admin_user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.patch(
    "/configs/{config_id}",
    response_model=WatermarkConfigResponse,
    status_code=status.HTTP_200_OK,
)
async def update_watermark_config(
    config_id: uuid.UUID,
    payload: WatermarkConfigUpdate,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.watermarks.update")),
    db_session: AsyncSession = Depends(get_db_session),
) -> WatermarkConfigResponse:
    """Update a watermark configuration and increment its version."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _service.update_config(
        db_session,
        admin_user=principal.user,
        config_id=config_id,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/configs/{config_id}/activate",
    response_model=WatermarkConfigResponse,
    status_code=status.HTTP_200_OK,
)
async def activate_watermark_config(
    config_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.watermarks.activate")),
    db_session: AsyncSession = Depends(get_db_session),
) -> WatermarkConfigResponse:
    """Activate a watermark configuration."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _service.set_activation(
        db_session,
        admin_user=principal.user,
        config_id=config_id,
        active=True,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/configs/{config_id}/deactivate",
    response_model=WatermarkConfigResponse,
    status_code=status.HTTP_200_OK,
)
async def deactivate_watermark_config(
    config_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.watermarks.activate")),
    db_session: AsyncSession = Depends(get_db_session),
) -> WatermarkConfigResponse:
    """Deactivate a watermark configuration."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _service.set_activation(
        db_session,
        admin_user=principal.user,
        config_id=config_id,
        active=False,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/preview",
    response_model=WatermarkPreviewResponse,
    status_code=status.HTTP_200_OK,
)
async def preview_watermark_config(
    payload: WatermarkPreviewRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.watermarks.read")),
    db_session: AsyncSession = Depends(get_db_session),
) -> WatermarkPreviewResponse:
    """Render an authentic server-side Pillow watermark comparison preview."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    return await _service.preview_watermark(
        db_session,
        admin_user=principal.user,
        payload=payload,
        storage=_get_storage(request, settings),
        bucket=settings.s3_uploads_bucket,
    )


@router.post(
    "/reprocess",
    response_model=ReprocessResponse,
    status_code=status.HTTP_200_OK,
)
async def reprocess_watermarked_images(
    payload: ReprocessRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.watermarks.reprocess")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ReprocessResponse:
    """Preview affected count or run confirmed bulk watermarking from preserved originals."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _service.reprocess_images(
        db_session,
        admin_user=principal.user,
        payload=payload,
        storage=_get_storage(request, settings),
        bucket=settings.s3_uploads_bucket,
        request_id=req_id,
        ip_address=ip,
    )
