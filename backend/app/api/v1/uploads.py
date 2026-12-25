"""Presigned upload, completion, scan polling, authorized download, and deletion."""

import uuid
from collections.abc import Callable
from typing import Any

from fastapi import APIRouter, Body, Depends, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.csrf import validate_origin_and_csrf
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_current_principal,
    get_runtime_settings,
)
from app.schemas.uploads import (
    UploadCompleteRequest,
    UploadDownloadResponse,
    UploadPresignRequest,
    UploadPresignResponse,
    UploadStatusResponse,
)
from app.services.storage_service import (
    ObjectStorageBackend,
    S3ObjectStorageBackend,
    StorageService,
)
from app.workers.upload_scan_worker import dispatch_upload_scan

router = APIRouter(prefix="/uploads", tags=["uploads"])
_storage_service = StorageService()


def _get_storage(request: Request, settings: Settings) -> ObjectStorageBackend:
    override = getattr(request.app.state, "storage_backend", None)
    if override is not None:
        return override  # type: ignore[no-any-return]
    return S3ObjectStorageBackend(settings)


def _get_dispatcher(request: Request) -> Callable[[uuid.UUID], Any]:
    override = getattr(request.app.state, "upload_scan_dispatcher", None)
    if override is not None:
        return override  # type: ignore[no-any-return]
    return dispatch_upload_scan


def _request_meta(request: Request) -> tuple[str | None, str]:
    req_id = getattr(request.state, "request_id", None)
    ip = request.client.host if request.client else "127.0.0.1"
    return req_id, ip


@router.post("/presign", response_model=UploadPresignResponse, status_code=status.HTTP_201_CREATED)
async def presign_upload(
    payload: UploadPresignRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> UploadPresignResponse:
    """Create a pending attachment in quarantine and issue a short-lived presigned PUT URL."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _storage_service.presign_upload(
        db_session,
        user_id=principal.user.id,
        user_role=principal.user.account_type,
        payload=payload,
        storage=_get_storage(request, settings),
        settings=settings,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/{upload_id}/complete",
    response_model=UploadStatusResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def complete_upload(
    upload_id: uuid.UUID,
    request: Request,
    payload: UploadCompleteRequest = Body(default_factory=UploadCompleteRequest),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> UploadStatusResponse:
    """Verify object in quarantine and trigger Celery ClamAV/EXIF malware scanning."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _storage_service.complete_upload(
        db_session,
        upload_id=upload_id,
        payload=payload,
        user_id=principal.user.id,
        user_role=principal.user.account_type,
        storage=_get_storage(request, settings),
        settings=settings,
        scan_dispatcher=_get_dispatcher(request),
        request_id=req_id,
        ip_address=ip,
    )


@router.get(
    "/{upload_id}/status",
    response_model=UploadStatusResponse,
    status_code=status.HTTP_200_OK,
)
async def get_upload_status(
    upload_id: uuid.UUID,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> UploadStatusResponse:
    """Poll authoritative upload scan status."""
    return await _storage_service.get_status(
        db_session,
        upload_id=upload_id,
        viewer_user_id=principal.user.id,
        viewer_role=principal.user.account_type,
        viewer_permissions=principal.permissions,
    )


@router.get(
    "/{upload_id}/download",
    response_model=UploadDownloadResponse,
    status_code=status.HTTP_200_OK,
)
async def download_upload(
    upload_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> UploadDownloadResponse:
    """Authorize and issue a short-lived presigned GET URL only for CLEAN scanned objects."""
    settings = get_runtime_settings(request)
    return await _storage_service.get_download_url(
        db_session,
        upload_id=upload_id,
        viewer_user_id=principal.user.id,
        viewer_role=principal.user.account_type,
        viewer_permissions=principal.permissions,
        storage=_get_storage(request, settings),
        settings=settings,
    )


@router.get(
    "/{upload_id}/processed",
    response_model=UploadDownloadResponse,
    status_code=status.HTTP_200_OK,
)
async def download_processed_preview(
    upload_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> UploadDownloadResponse:
    """Issue a short-lived presigned GET URL strictly for server-watermarked derivatives."""
    settings = get_runtime_settings(request)
    return await _storage_service.get_processed_preview_url(
        db_session,
        upload_id=upload_id,
        viewer_user_id=principal.user.id,
        viewer_role=principal.user.account_type,
        viewer_permissions=principal.permissions,
        storage=_get_storage(request, settings),
        settings=settings,
    )


@router.delete("/{upload_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_upload(
    upload_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> Response:
    """Soft-delete owned upload metadata and remove underlying S3 objects."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    await _storage_service.delete_upload(
        db_session,
        upload_id=upload_id,
        user_id=principal.user.id,
        user_role=principal.user.account_type,
        storage=_get_storage(request, settings),
        request_id=req_id,
        ip_address=ip,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
