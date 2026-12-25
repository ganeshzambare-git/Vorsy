"""Celery malware scanning worker with ClamAV, EICAR isolation, and Pillow EXIF stripping."""

import asyncio
import hashlib
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from io import BytesIO
from typing import Any, Protocol

import clamd
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings, get_settings
from app.core.logging import get_logger
from app.db.session import create_engine_from_settings
from app.exceptions import ValidationError
from app.models.marketplace import Category, DocumentAttachment, Project
from app.services.audit_service import record_audit_log
from app.services.storage_service import (
    ObjectStorageBackend,
    S3ObjectStorageBackend,
    inspect_and_validate_content,
    strip_image_exif_and_verify,
)
from app.services.watermark_service import apply_project_watermarks
from app.workers.celery_app import celery_app

logger = get_logger(__name__)


@dataclass(frozen=True)
class ScanVerdict:
    """Result returned by a malware scanner adapter."""

    clean: bool
    signature: str | None = None
    transient_error: bool = False
    detail: str | None = None


class MalwareScannerBackend(Protocol):
    """Protocol implemented by ClamAV or deterministic security test scanners."""

    async def scan_bytes(self, data: bytes) -> ScanVerdict:
        """Scan raw object bytes and return fail-closed verdict."""
        ...


class ClamAVScannerBackend:
    """ClamAV network socket (`clamd`) scanner over INSTREAM without disk writes."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    async def scan_bytes(self, data: bytes) -> ScanVerdict:
        """Scan raw bytes via clamd; never return clean when scanner fails or times out."""

        def _instream_scan() -> Any:
            cd = clamd.ClamdNetworkSocket(
                host=self._settings.clamav_host,
                port=self._settings.clamav_port,
                timeout=self._settings.clamav_timeout_seconds,
            )
            return cd.instream(BytesIO(data))

        try:
            result = await asyncio.to_thread(_instream_scan)
        except (clamd.ClamdError, OSError, TimeoutError) as exc:
            logger.warning(
                "clamav_scan_unavailable",
                error_type=type(exc).__name__,
            )
            return ScanVerdict(
                clean=False,
                transient_error=True,
                detail="Malware scanner unavailable or timed out.",
            )

        stream_outcome = result.get("stream") if isinstance(result, dict) else None
        if not isinstance(stream_outcome, tuple) or len(stream_outcome) < 1:
            return ScanVerdict(
                clean=False,
                transient_error=True,
                detail="Malformed response from malware scanner.",
            )

        status_flag = str(stream_outcome[0]).upper()
        sig = str(stream_outcome[1]) if len(stream_outcome) > 1 and stream_outcome[1] else None
        if status_flag == "OK":
            return ScanVerdict(clean=True, detail="OK")
        if status_flag == "FOUND":
            return ScanVerdict(
                clean=False,
                signature=sig or "Malware.Found",
                detail=f"Infected object quarantined: {sig or 'Malware.Found'}",
            )
        return ScanVerdict(
            clean=False,
            transient_error=True,
            detail=f"Unexpected scanner status: {status_flag}",
        )


async def process_upload_scan(
    session: AsyncSession,
    *,
    upload_id: uuid.UUID,
    storage: ObjectStorageBackend,
    scanner: MalwareScannerBackend,
    settings: Settings,
) -> str:
    """Execute full fail-closed quarantine -> ClamAV -> content/EXIF -> clean/rejected pipeline."""
    await session.execute(text("SET LOCAL app.current_user_role = 'admin'"))
    att = (
        await session.execute(
            select(DocumentAttachment)
            .where(DocumentAttachment.id == upload_id, DocumentAttachment.deleted_at.is_(None))
            .with_for_update()
        )
    ).scalar_one_or_none()
    if att is None:
        return "missing"

    # Idempotency guard against duplicate task delivery
    if att.scan_status in {"clean", "infected"}:
        return att.scan_status

    q_key = att.quarantine_key or att.object_key
    try:
        raw_bytes = await storage.get_object_bytes(bucket=att.storage_bucket, key=q_key)
    except ValidationError:
        att.scan_status = "failed"
        att.scan_details = "Quarantined object missing before scan."
        att.scanned_at = datetime.now(UTC)
        await session.commit()
        return "failed"

    verdict = await scanner.scan_bytes(raw_bytes)
    now = datetime.now(UTC)

    # Critical fail-closed rule: scanner errors or timeouts must NEVER mark file clean.
    if verdict.transient_error:
        att.scan_status = "failed"
        att.scan_details = verdict.detail or "Scanner unavailable."
        att.scanned_at = now
        await record_audit_log(
            session,
            actor_user_id=att.uploader_user_id,
            actor_role="system",
            action="upload.scan_failed",
            entity_type="document_attachment",
            entity_id=att.id,
            after_state={"scan_status": "failed"},
            reason=att.scan_details,
        )
        await session.commit()
        return "failed"

    if not verdict.clean:
        rejected_key = f"rejected/{att.uploader_user_id}/{att.id}/{att.original_filename}"
        await storage.put_object_bytes(
            bucket=att.storage_bucket,
            key=rejected_key,
            data=raw_bytes,
            content_type="application/octet-stream",
        )
        await storage.delete_object(bucket=att.storage_bucket, key=q_key)
        att.object_key = rejected_key
        att.scan_status = "infected"
        att.scan_details = verdict.detail or verdict.signature or "Malware detected."
        att.scanned_at = now
        await record_audit_log(
            session,
            actor_user_id=att.uploader_user_id,
            actor_role="system",
            action="upload.infected_rejected",
            entity_type="document_attachment",
            entity_id=att.id,
            after_state={"scan_status": "infected", "rejected_key": rejected_key},
            reason=verdict.signature,
        )
        await session.commit()
        return "infected"

    # Clean AV verdict -> enforce magic bytes, PDF/image integrity & pixel limits
    try:
        verified_mime, width, height = inspect_and_validate_content(
            raw_bytes, declared_mime=att.mime_type, settings=settings
        )
        clean_bytes = (
            strip_image_exif_and_verify(raw_bytes, mime_type=verified_mime, settings=settings)
            if verified_mime != "application/pdf"
            else raw_bytes
        )
    except ValidationError as exc:
        await storage.delete_object(bucket=att.storage_bucket, key=q_key)
        att.scan_status = "failed"
        att.scan_details = exc.message
        att.scanned_at = now
        await record_audit_log(
            session,
            actor_user_id=att.uploader_user_id,
            actor_role="system",
            action="upload.validation_failed",
            entity_type="document_attachment",
            entity_id=att.id,
            after_state={"scan_status": "failed"},
            reason=exc.message,
        )
        await session.commit()
        return "failed"

    clean_key = f"clean/{att.uploader_user_id}/{att.id}/{att.original_filename}"
    await storage.put_object_bytes(
        bucket=att.storage_bucket,
        key=clean_key,
        data=clean_bytes,
        content_type=verified_mime,
    )
    # Verify promoted object exists before removing quarantine object
    await storage.head_object(bucket=att.storage_bucket, key=clean_key)
    await storage.delete_object(bucket=att.storage_bucket, key=q_key)

    att.object_key = clean_key
    att.clean_key = clean_key
    att.size_bytes = len(clean_bytes)
    att.sha256_checksum = hashlib.sha256(clean_bytes).hexdigest()
    att.width = width
    att.height = height
    att.scan_status = "clean"
    att.scan_details = "Clean (ClamAV + content/EXIF verified)"
    att.scanned_at = now

    if att.entity_type == "project" and verified_mime != "application/pdf":
        category_slug = (
            await session.execute(
                select(Category.slug)
                .join(Project, Project.category_id == Category.id)
                .where(Project.id == att.entity_id)
            )
        ).scalar_one_or_none()
        wm = apply_project_watermarks(
            clean_bytes,
            mime_type=verified_mime,
            category_slug=str(category_slug) if category_slug else None,
        )
        if wm.watermark_applied:
            processed_key = f"processed/{att.uploader_user_id}/{att.id}/{att.original_filename}"
            await storage.put_object_bytes(
                bucket=att.storage_bucket,
                key=processed_key,
                data=wm.data,
                content_type=verified_mime,
            )
            att.processed_key = processed_key
            att.watermark_applied = True
            att.sponsor_co_branded = wm.sponsor_co_branded

    await record_audit_log(
        session,
        actor_user_id=att.uploader_user_id,
        actor_role="system",
        action="upload.scan_clean",
        entity_type="document_attachment",
        entity_id=att.id,
        after_state={
            "scan_status": "clean",
            "clean_key": clean_key,
            "processed_key": att.processed_key,
            "watermark_applied": att.watermark_applied,
            "sponsor_co_branded": att.sponsor_co_branded,
            "width": width,
            "height": height,
        },
    )
    await session.commit()
    return "clean"


async def _run_scan_job(upload_id_str: str) -> str:
    settings = get_settings()
    engine = create_engine_from_settings(settings)
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    storage = S3ObjectStorageBackend(settings)
    scanner = ClamAVScannerBackend(settings)
    try:
        async with factory() as session:
            return await process_upload_scan(
                session,
                upload_id=uuid.UUID(upload_id_str),
                storage=storage,
                scanner=scanner,
                settings=settings,
            )
    finally:
        await engine.dispose()


@celery_app.task(  # type: ignore[untyped-decorator]
    name="vorksy.uploads.scan_attachment",
    bind=True,
    max_retries=2,
    default_retry_delay=15,
)
def scan_uploaded_attachment_task(self: Any, upload_id_str: str) -> str:
    """Celery task entrypoint scanning a completed quarantined upload."""
    outcome = asyncio.run(_run_scan_job(upload_id_str))
    if outcome == "failed" and self.request.retries < self.max_retries:
        logger.warning("retrying_failed_upload_scan", upload_id=upload_id_str)
    return outcome


def dispatch_upload_scan(upload_id: uuid.UUID) -> None:
    """Dispatch Celery scan task, failing safe if broker is unavailable locally."""
    settings = get_settings()
    if settings.celery_task_always_eager:
        scan_uploaded_attachment_task.apply(args=[str(upload_id)])
        return
    try:
        scan_uploaded_attachment_task.delay(str(upload_id))
    except Exception as exc:
        logger.warning(
            "celery_dispatch_unavailable",
            upload_id=str(upload_id),
            error_type=type(exc).__name__,
        )
