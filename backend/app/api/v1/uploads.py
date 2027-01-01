"""Presigned upload, completion, scan polling, authorized download, and deletion."""

import hashlib
import uuid
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Body, Depends, Query, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.csrf import validate_origin_and_csrf
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_current_principal,
    get_runtime_settings,
)
from app.models.marketplace import DocumentAttachment
from app.schemas.uploads import (
    UploadCompleteRequest,
    UploadDownloadResponse,
    UploadPresignRequest,
    UploadPresignResponse,
    UploadStatusResponse,
)
from app.services.profile_service import set_actor_rls
from app.services.storage_service import (
    LocalDiskObjectStorageBackend,
    ObjectStorageBackend,
    S3ObjectStorageBackend,
    StorageService,
    inspect_and_validate_content,
    normalize_filename,
    strip_image_exif_and_verify,
    verify_local_storage_token,
)
from app.workers.upload_scan_worker import dispatch_upload_scan

router = APIRouter(prefix="/uploads", tags=["uploads"])
_storage_service = StorageService()
_EICAR_SIGNATURE = b"EICAR-STANDARD-ANTIVIRUS-TEST-FILE"


def _is_s3_configured(settings: Settings) -> bool:
    return bool(
        (settings.aws_access_key_id and settings.aws_secret_access_key)
        or settings.s3_endpoint_url
    )


def _get_storage(request: Request, settings: Settings) -> ObjectStorageBackend:
    override = getattr(request.app.state, "storage_backend", None)
    if override is not None:
        return override  # type: ignore[no-any-return]
    if _is_s3_configured(settings):
        return S3ObjectStorageBackend(settings)
    return LocalDiskObjectStorageBackend(
        settings, url_prefix=f"{settings.api_v1_prefix}/uploads/local"
    )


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
    storage = _get_storage(request, settings)
    has_override_dispatcher = getattr(request.app.state, "upload_scan_dispatcher", None) is not None
    status_resp = await _storage_service.complete_upload(
        db_session,
        upload_id=upload_id,
        payload=payload,
        user_id=principal.user.id,
        user_role=principal.user.account_type,
        storage=storage,
        settings=settings,
        scan_dispatcher=_get_dispatcher(request)
        if (_is_s3_configured(settings) or has_override_dispatcher)
        else (lambda _uid: None),
        request_id=req_id,
        ip_address=ip,
    )
    if not _is_s3_configured(settings) and not has_override_dispatcher:
        # Inline magic-byte + Pillow EXIF-strip scan when Celery/S3 are absent.
        await set_actor_rls(db_session, user_id=principal.user.id, role=principal.user.account_type)
        att = (
            await db_session.execute(
                select(DocumentAttachment).where(DocumentAttachment.id == upload_id)
            )
        ).scalar_one_or_none()
        if att is not None and att.scan_status == "pending":
            q_key = att.quarantine_key or att.object_key
            try:
                raw_bytes = await storage.get_object_bytes(
                    bucket=att.storage_bucket, key=q_key
                )
                if _EICAR_SIGNATURE in raw_bytes:
                    att.scan_status = "infected"
                    att.scan_details = "EICAR signature detected."
                else:
                    mime, width, height = inspect_and_validate_content(
                        raw_bytes, declared_mime=att.mime_type, settings=settings
                    )
                    clean_bytes = (
                        strip_image_exif_and_verify(raw_bytes, mime_type=mime, settings=settings)
                        if mime.startswith("image/")
                        else raw_bytes
                    )
                    clean_key = q_key.replace("quarantine/", "clean/", 1)
                    await storage.put_object_bytes(
                        bucket=att.storage_bucket,
                        key=clean_key,
                        data=clean_bytes,
                        content_type=mime,
                    )
                    await storage.delete_object(bucket=att.storage_bucket, key=q_key)
                    att.clean_key = clean_key
                    att.object_key = clean_key
                    att.mime_type = mime
                    att.width = width
                    att.height = height
                    att.size_bytes = len(clean_bytes)
                    att.sha256_checksum = hashlib.sha256(clean_bytes).hexdigest()
                    att.scan_status = "clean"
                    att.scanned_at = datetime.now(UTC)
                    att.scan_details = "Verified clean via inline validation and EXIF sanitization."
            except Exception as exc:
                att.scan_status = "failed"
                att.scanned_at = datetime.now(UTC)
                att.scan_details = str(exc)[:250]
            await db_session.flush()
            await db_session.refresh(att)
            await db_session.commit()
            return await _storage_service.get_status(
                db_session,
                upload_id=upload_id,
                viewer_user_id=principal.user.id,
                viewer_role=principal.user.account_type,
                viewer_permissions=principal.permissions,
            )
    return status_resp


@router.put("/local/put", status_code=status.HTTP_200_OK)
async def local_signed_put(
    request: Request,
    token: str = Query(..., min_length=10),
) -> Response:
    """Accept bytes for a signed local quarantine upload URL."""
    settings = get_runtime_settings(request)
    claims = verify_local_storage_token(settings, token, expected_action="put")
    body = await request.body()
    max_bytes = max(settings.upload_max_image_bytes, settings.upload_max_pdf_bytes)
    if len(body) > max_bytes:
        return Response(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
    storage = LocalDiskObjectStorageBackend(settings)
    await storage.put_object_bytes(
        bucket=str(claims["b"]),
        key=str(claims["k"]),
        data=body,
        content_type=str(claims.get("ct") or "application/octet-stream"),
    )
    return Response(status_code=status.HTTP_200_OK)


@router.get("/local/get", status_code=status.HTTP_200_OK)
async def local_signed_get(
    request: Request,
    token: str = Query(..., min_length=10),
) -> Response:
    """Serve bytes for a signed local clean-object download URL."""
    settings = get_runtime_settings(request)
    claims = verify_local_storage_token(settings, token, expected_action="get")
    storage = LocalDiskObjectStorageBackend(settings)
    data = await storage.get_object_bytes(bucket=str(claims["b"]), key=str(claims["k"]))
    filename = normalize_filename(str(claims.get("fn") or "download"))
    content_type = str(claims.get("ct") or "application/octet-stream")
    return Response(
        content=data,
        media_type=content_type,
        headers={
            "Content-Disposition": f'inline; filename="{filename}"',
            "Cache-Control": "private, no-store",
        },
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
