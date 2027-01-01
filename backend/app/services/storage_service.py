"""Private S3 object storage backend, inspection, EXIF stripping, and downloads."""

import asyncio
import base64
import hashlib
import hmac
import json
import re
import tempfile
import threading
import time
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from io import BytesIO
from pathlib import Path
from typing import Any, Protocol
from urllib.parse import urlencode

import boto3
from botocore.config import Config as BotoConfig
from botocore.exceptions import BotoCoreError, ClientError, NoCredentialsError
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.logging import get_logger
from app.exceptions import (
    ForbiddenError,
    NotFoundError,
    ServiceUnavailableError,
    ValidationError,
)
from app.models.contracts import Contract, Milestone, MilestoneSubmission
from app.models.marketplace import DocumentAttachment, Project
from app.models.profiles import ClientProfile
from app.schemas.uploads import (
    UploadCompleteRequest,
    UploadDownloadResponse,
    UploadPresignRequest,
    UploadPresignResponse,
    UploadStatusResponse,
)
from app.services.audit_service import record_audit_log
from app.services.profile_service import set_actor_rls

logger = get_logger(__name__)

_EXTENSION_BY_MIME = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "application/pdf": ".pdf",
}

_ALLOWED_EXTENSIONS_BY_MIME = {
    "image/jpeg": {".jpg", ".jpeg"},
    "image/png": {".png"},
    "image/webp": {".webp"},
    "application/pdf": {".pdf"},
}


@dataclass(frozen=True)
class StoredObjectInfo:
    """Authoritative object metadata retrieved directly from storage."""

    size_bytes: int
    content_type: str | None


class ObjectStorageBackend(Protocol):
    """Protocol abstracting private S3 storage vs deterministic test doubles."""

    async def generate_presigned_put(
        self,
        *,
        bucket: str,
        key: str,
        content_type: str,
        expires_in: int,
    ) -> str:
        """Issue short-lived presigned PUT URL."""
        ...

    async def generate_presigned_get(
        self,
        *,
        bucket: str,
        key: str,
        expires_in: int,
        filename: str,
        content_type: str,
    ) -> str:
        """Issue short-lived presigned GET URL for clean objects."""
        ...

    async def head_object(self, *, bucket: str, key: str) -> StoredObjectInfo:
        """Inspect object size and metadata without trusting client input."""
        ...

    async def get_object_bytes(self, *, bucket: str, key: str) -> bytes:
        """Fetch raw object bytes from storage."""
        ...

    async def put_object_bytes(
        self,
        *,
        bucket: str,
        key: str,
        data: bytes,
        content_type: str,
    ) -> None:
        """Upload sanitized/verified bytes directly into private storage."""
        ...

    async def delete_object(self, *, bucket: str, key: str) -> None:
        """Remove object from storage."""
        ...


class S3ObjectStorageBackend:
    """Private AWS S3 backend enforcing SSE-AES256 encryption and regional configuration."""

    def __init__(self, settings: Settings, *, boto_s3_client: Any | None = None) -> None:
        self._settings = settings
        self._boto_client = boto_s3_client

    def _client(self) -> Any:
        if self._boto_client is not None:
            return self._boto_client
        cfg = BotoConfig(
            region_name=self._settings.aws_region,
            signature_version="s3v4",
            connect_timeout=5.0,
            read_timeout=15.0,
            retries={"max_attempts": 2, "mode": "standard"},
        )
        kwargs: dict[str, Any] = {"region_name": self._settings.aws_region, "config": cfg}
        if self._settings.s3_endpoint_url:
            kwargs["endpoint_url"] = self._settings.s3_endpoint_url
        if self._settings.aws_access_key_id and self._settings.aws_secret_access_key:
            kwargs["aws_access_key_id"] = self._settings.aws_access_key_id
            kwargs["aws_secret_access_key"] = self._settings.aws_secret_access_key
            if self._settings.aws_session_token:
                kwargs["aws_session_token"] = self._settings.aws_session_token
        return boto3.client("s3", **kwargs)

    async def generate_presigned_put(
        self,
        *,
        bucket: str,
        key: str,
        content_type: str,
        expires_in: int,
    ) -> str:
        try:
            client = self._client()
            return str(
                await asyncio.to_thread(
                    client.generate_presigned_url,
                    "put_object",
                    Params={
                        "Bucket": bucket,
                        "Key": key,
                        "ContentType": content_type,
                        "ServerSideEncryption": "AES256",
                    },
                    ExpiresIn=expires_in,
                )
            )
        except (NoCredentialsError, ClientError, BotoCoreError) as exc:
            logger.warning("s3_presign_put_failed", error_type=type(exc).__name__)
            raise ServiceUnavailableError(
                "File upload service is temporarily unavailable.",
                code="STORAGE_UNAVAILABLE",
            ) from exc

    async def generate_presigned_get(
        self,
        *,
        bucket: str,
        key: str,
        expires_in: int,
        filename: str,
        content_type: str,
    ) -> str:
        try:
            client = self._client()
            safe_disp = f'inline; filename="{normalize_filename(filename)}"'
            return str(
                await asyncio.to_thread(
                    client.generate_presigned_url,
                    "get_object",
                    Params={
                        "Bucket": bucket,
                        "Key": key,
                        "ResponseContentType": content_type,
                        "ResponseContentDisposition": safe_disp,
                    },
                    ExpiresIn=expires_in,
                )
            )
        except (NoCredentialsError, ClientError, BotoCoreError) as exc:
            logger.warning("s3_presign_get_failed", error_type=type(exc).__name__)
            raise ServiceUnavailableError(
                "File download service is temporarily unavailable.",
                code="STORAGE_UNAVAILABLE",
            ) from exc

    async def head_object(self, *, bucket: str, key: str) -> StoredObjectInfo:
        try:
            client = self._client()
            res = await asyncio.to_thread(client.head_object, Bucket=bucket, Key=key)
            return StoredObjectInfo(
                size_bytes=int(res["ContentLength"]),
                content_type=res.get("ContentType"),
            )
        except ClientError as exc:
            err_code = str(exc.response.get("Error", {}).get("Code", ""))
            if err_code in {"404", "NoSuchKey", "NotFound"}:
                raise ValidationError(
                    "Uploaded file was not found in quarantine storage.",
                    code="UPLOAD_OBJECT_MISSING",
                ) from exc
            raise ServiceUnavailableError(
                "File inspection service is temporarily unavailable.",
                code="STORAGE_UNAVAILABLE",
            ) from exc
        except (NoCredentialsError, BotoCoreError) as exc:
            raise ServiceUnavailableError(
                "File inspection service is temporarily unavailable.",
                code="STORAGE_UNAVAILABLE",
            ) from exc

    async def get_object_bytes(self, *, bucket: str, key: str) -> bytes:
        try:
            client = self._client()

            def _read_all() -> bytes:
                obj = client.get_object(Bucket=bucket, Key=key)
                body = obj["Body"]
                try:
                    return bytes(body.read())
                finally:
                    body.close()

            return await asyncio.to_thread(_read_all)
        except ClientError as exc:
            err_code = str(exc.response.get("Error", {}).get("Code", ""))
            if err_code in {"404", "NoSuchKey", "NotFound"}:
                raise ValidationError(
                    "Uploaded file was not found in quarantine storage.",
                    code="UPLOAD_OBJECT_MISSING",
                ) from exc
            raise ServiceUnavailableError(
                "Unable to read object from storage.",
                code="STORAGE_UNAVAILABLE",
            ) from exc
        except (NoCredentialsError, BotoCoreError) as exc:
            raise ServiceUnavailableError(
                "Unable to read object from storage.",
                code="STORAGE_UNAVAILABLE",
            ) from exc

    async def put_object_bytes(
        self,
        *,
        bucket: str,
        key: str,
        data: bytes,
        content_type: str,
    ) -> None:
        try:
            client = self._client()
            await asyncio.to_thread(
                client.put_object,
                Bucket=bucket,
                Key=key,
                Body=data,
                ContentType=content_type,
                ServerSideEncryption="AES256",
            )
        except (NoCredentialsError, ClientError, BotoCoreError) as exc:
            raise ServiceUnavailableError(
                "Unable to store processed file safely.",
                code="STORAGE_UNAVAILABLE",
            ) from exc

    async def delete_object(self, *, bucket: str, key: str) -> None:
        try:
            client = self._client()
            await asyncio.to_thread(client.delete_object, Bucket=bucket, Key=key)
        except (NoCredentialsError, ClientError, BotoCoreError) as exc:
            logger.warning("s3_delete_failed", error_type=type(exc).__name__)


class InMemoryObjectStorageBackend:
    """Thread-safe in-memory storage double preserving exact bucket/key quarantine isolation."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._objects: dict[tuple[str, str], tuple[bytes, str]] = {}

    async def generate_presigned_put(
        self,
        *,
        bucket: str,
        key: str,
        content_type: str,
        expires_in: int,
    ) -> str:
        return f"https://s3-quarantine.local/{bucket}/{key}?X-Amz-Expires={expires_in}"

    async def generate_presigned_get(
        self,
        *,
        bucket: str,
        key: str,
        expires_in: int,
        filename: str,
        content_type: str,
    ) -> str:
        return f"https://s3-clean.local/{bucket}/{key}?X-Amz-Expires={expires_in}"

    async def head_object(self, *, bucket: str, key: str) -> StoredObjectInfo:
        with self._lock:
            entry = self._objects.get((bucket, key))
        if entry is None:
            raise ValidationError(
                "Uploaded file was not found in quarantine storage.",
                code="UPLOAD_OBJECT_MISSING",
            )
        data, ctype = entry
        return StoredObjectInfo(size_bytes=len(data), content_type=ctype)

    async def get_object_bytes(self, *, bucket: str, key: str) -> bytes:
        with self._lock:
            entry = self._objects.get((bucket, key))
        if entry is None:
            raise ValidationError(
                "Uploaded file was not found in quarantine storage.",
                code="UPLOAD_OBJECT_MISSING",
            )
        return entry[0]

    async def put_object_bytes(
        self,
        *,
        bucket: str,
        key: str,
        data: bytes,
        content_type: str,
    ) -> None:
        with self._lock:
            self._objects[(bucket, key)] = (data, content_type)

    async def delete_object(self, *, bucket: str, key: str) -> None:
        with self._lock:
            self._objects.pop((bucket, key), None)

    def has_object(self, *, bucket: str, key: str) -> bool:
        """Inspect test storage without bypassing API guards."""
        with self._lock:
            return (bucket, key) in self._objects


def _local_storage_hmac_key(settings: Settings) -> bytes:
    seed_str = settings.jwt_private_key_pem or "vorksy-local-storage"
    return hashlib.sha256(seed_str.encode("utf-8")).digest()


def sign_local_storage_token(
    settings: Settings,
    *,
    action: str,
    bucket: str,
    key: str,
    content_type: str,
    expires_in: int,
    filename: str = "",
) -> str:
    """Create a short-lived HMAC-SHA256 signed token for local quarantine/clean storage."""
    payload = {
        "act": action,
        "b": bucket,
        "k": key,
        "ct": content_type,
        "fn": filename,
        "exp": int(time.time()) + expires_in,
    }
    encoded_json = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    raw = base64.urlsafe_b64encode(encoded_json).decode("ascii")
    key_bytes = _local_storage_hmac_key(settings)
    sig = hmac.new(key_bytes, raw.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{raw}.{sig}"


def verify_local_storage_token(
    settings: Settings,
    token: str,
    *,
    expected_action: str,
) -> dict[str, Any]:
    """Verify HMAC signature and expiry of a local storage upload/download token."""
    try:
        raw, sig = token.split(".", 1)
    except ValueError as exc:
        raise ValidationError("Invalid storage token.", code="INVALID_STORAGE_TOKEN") from exc
    expected_sig = hmac.new(
        _local_storage_hmac_key(settings), raw.encode("ascii"), hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        raise ForbiddenError("Invalid storage signature.", code="INVALID_STORAGE_SIGNATURE")
    try:
        payload = json.loads(base64.urlsafe_b64decode(raw.encode("ascii")).decode("utf-8"))
    except Exception as exc:
        raise ValidationError("Malformed storage token.", code="INVALID_STORAGE_TOKEN") from exc
    if payload.get("act") != expected_action:
        raise ForbiddenError("Storage action mismatch.", code="INVALID_STORAGE_ACTION")
    if int(payload.get("exp", 0)) < int(time.time()):
        raise ForbiddenError("Storage URL has expired.", code="STORAGE_URL_EXPIRED")
    return dict(payload)


class LocalDiskObjectStorageBackend:
    """Local-disk fallback storage with HMAC-signed URLs when S3 credentials are absent."""

    def __init__(self, settings: Settings, *, url_prefix: str = "/api/v1/uploads/local") -> None:
        self._settings = settings
        self._url_prefix = url_prefix.rstrip("/")
        self._root = (Path(tempfile.gettempdir()) / "vorksy_storage").resolve()
        self._root.mkdir(parents=True, exist_ok=True)

    def _resolve_path(self, bucket: str, key: str) -> Path:
        safe_bucket = re.sub(r"[^a-zA-Z0-9._-]", "_", bucket)
        target = (self._root / safe_bucket / key).resolve()
        if not target.is_relative_to(self._root):
            raise ForbiddenError("Invalid storage key path.", code="INVALID_STORAGE_PATH")
        return target

    async def generate_presigned_put(
        self,
        *,
        bucket: str,
        key: str,
        content_type: str,
        expires_in: int,
    ) -> str:
        token = sign_local_storage_token(
            self._settings,
            action="put",
            bucket=bucket,
            key=key,
            content_type=content_type,
            expires_in=expires_in,
        )
        return f"{self._url_prefix}/put?{urlencode({'token': token})}"

    async def generate_presigned_get(
        self,
        *,
        bucket: str,
        key: str,
        expires_in: int,
        filename: str,
        content_type: str,
    ) -> str:
        token = sign_local_storage_token(
            self._settings,
            action="get",
            bucket=bucket,
            key=key,
            content_type=content_type,
            expires_in=expires_in,
            filename=normalize_filename(filename),
        )
        return f"{self._url_prefix}/get?{urlencode({'token': token})}"

    async def head_object(self, *, bucket: str, key: str) -> StoredObjectInfo:
        path = self._resolve_path(bucket, key)
        meta_path = Path(f"{path}.meta.json")

        def _read_meta() -> StoredObjectInfo:
            if not path.is_file():
                raise ValidationError(
                    "Uploaded file was not found in quarantine storage.",
                    code="UPLOAD_OBJECT_MISSING",
                )
            ctype: str | None = None
            if meta_path.is_file():
                try:
                    ctype = json.loads(meta_path.read_text(encoding="utf-8")).get("content_type")
                except Exception:
                    ctype = None
            return StoredObjectInfo(size_bytes=path.stat().st_size, content_type=ctype)

        return await asyncio.to_thread(_read_meta)

    async def get_object_bytes(self, *, bucket: str, key: str) -> bytes:
        path = self._resolve_path(bucket, key)

        def _read_bytes() -> bytes:
            if not path.is_file():
                raise ValidationError(
                    "Uploaded file was not found in quarantine storage.",
                    code="UPLOAD_OBJECT_MISSING",
                )
            return path.read_bytes()

        return await asyncio.to_thread(_read_bytes)

    async def put_object_bytes(
        self,
        *,
        bucket: str,
        key: str,
        data: bytes,
        content_type: str,
    ) -> None:
        path = self._resolve_path(bucket, key)
        meta_path = Path(f"{path}.meta.json")

        def _write() -> None:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            meta_path.write_text(json.dumps({"content_type": content_type}), encoding="utf-8")

        await asyncio.to_thread(_write)

    async def delete_object(self, *, bucket: str, key: str) -> None:
        path = self._resolve_path(bucket, key)
        meta_path = Path(f"{path}.meta.json")

        def _delete() -> None:
            path.unlink(missing_ok=True)
            meta_path.unlink(missing_ok=True)

        await asyncio.to_thread(_delete)


def normalize_filename(raw_name: str, *, fallback_ext: str = "") -> str:
    """Sanitize browser-supplied filenames against traversal, null bytes, and special chars."""
    base = Path(raw_name.replace("\x00", "")).name
    stem = Path(base).stem
    ext = Path(base).suffix.lower()
    clean_stem = re.sub(r"[^a-zA-Z0-9._-]+", "-", stem).strip(".-_")[:80] or "document"
    clean_ext = ext if re.fullmatch(r"\.[a-z0-9]{1,8}", ext or "") else fallback_ext
    return f"{clean_stem}{clean_ext}"


def detect_mime_from_magic(raw_bytes: bytes) -> str:
    """Detect authoritative file MIME type from magic bytes."""
    if raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if raw_bytes.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if len(raw_bytes) >= 12 and raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WEBP":
        return "image/webp"
    if raw_bytes.startswith(b"%PDF-"):
        return "application/pdf"
    raise ValidationError(
        "Unsupported or spoofed file signature detected.",
        code="INVALID_FILE_SIGNATURE",
    )


def inspect_and_validate_content(
    raw_bytes: bytes,
    *,
    declared_mime: str,
    settings: Settings,
) -> tuple[str, int | None, int | None]:
    """Validate magic bytes, byte-size bounds, PDF trailer, and Pillow image dimensions."""
    if not raw_bytes:
        raise ValidationError("Uploaded file is empty.", code="EMPTY_FILE")

    detected_mime = detect_mime_from_magic(raw_bytes)
    if detected_mime != declared_mime:
        raise ValidationError(
            "Uploaded file content does not match declared MIME type.",
            code="MIME_SIGNATURE_MISMATCH",
        )

    max_bytes = (
        settings.upload_max_pdf_bytes
        if detected_mime == "application/pdf"
        else settings.upload_max_image_bytes
    )
    if len(raw_bytes) > max_bytes:
        raise ValidationError(
            "Uploaded file exceeds maximum allowed size.",
            code="FILE_TOO_LARGE",
        )

    if detected_mime == "application/pdf":
        if len(raw_bytes) < 64 or b"%%EOF" not in raw_bytes[-2048:]:
            raise ValidationError(
                "Malformed or truncated PDF document.",
                code="INVALID_PDF_STRUCTURE",
            )
        return detected_mime, None, None

    max_dim = settings.upload_max_image_dimension
    Image.MAX_IMAGE_PIXELS = max_dim * max_dim
    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(BytesIO(raw_bytes)) as img2:
            width, height = img2.size
            fmt = (img2.format or "").upper()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as exc:
        raise ValidationError(
            "Invalid or corrupted image file.",
            code="INVALID_IMAGE_FILE",
        ) from exc

    expected_pil_fmt = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}[
        detected_mime
    ]
    if fmt != expected_pil_fmt:
        raise ValidationError("Image format mismatch.", code="INVALID_IMAGE_FORMAT")
    if width <= 0 or height <= 0 or width > max_dim or height > max_dim:
        raise ValidationError(
            f"Image dimensions exceed {max_dim}x{max_dim} pixel safety limit.",
            code="IMAGE_DIMENSIONS_EXCEEDED",
        )
    return detected_mime, width, height


def strip_image_exif_and_verify(raw_bytes: bytes, *, mime_type: str, settings: Settings) -> bytes:
    """Re-encode an image without EXIF/GPS metadata and re-verify output integrity."""
    max_dim = settings.upload_max_image_dimension
    Image.MAX_IMAGE_PIXELS = max_dim * max_dim
    buf = BytesIO()
    with Image.open(BytesIO(raw_bytes)) as source_img:
        transposed = ImageOps.exif_transpose(source_img)
        if mime_type == "image/jpeg":
            if transposed.mode not in {"RGB", "L"}:
                transposed = transposed.convert("RGB")
            transposed.save(buf, format="JPEG", quality=92, optimize=True)
        elif mime_type == "image/png":
            transposed.save(buf, format="PNG", optimize=True)
        elif mime_type == "image/webp":
            transposed.save(buf, format="WEBP", quality=90)
        else:
            raise ValidationError(
                "Unsupported image format for EXIF stripping.", code="INVALID_IMAGE"
            )

    sanitized_bytes = buf.getvalue()
    # Re-verify sanitized output integrity before clean-prefix promotion
    inspect_and_validate_content(sanitized_bytes, declared_mime=mime_type, settings=settings)
    return sanitized_bytes


class StorageService:
    """Coordinates private quarantine uploads, validation, scan status, and authorized downloads."""

    def _to_status_response(self, att: DocumentAttachment) -> UploadStatusResponse:
        return UploadStatusResponse(
            id=att.id,
            entity_type=att.entity_type,
            entity_id=att.entity_id,
            original_filename=att.original_filename,
            mime_type=att.mime_type,
            size_bytes=att.size_bytes,
            sha256_checksum=att.sha256_checksum,
            scan_status=att.scan_status,
            is_downloadable=(att.scan_status == "clean" and att.deleted_at is None),
            watermark_applied=att.watermark_applied,
            sponsor_co_branded=att.sponsor_co_branded,
            processed_preview_available=(
                att.scan_status == "clean"
                and att.watermark_applied
                and bool(att.processed_key)
                and att.deleted_at is None
            ),
            width=att.width,
            height=att.height,
            scan_details=att.scan_details,
            scanned_at=att.scanned_at,
            created_at=att.created_at,
        )

    async def presign_upload(
        self,
        session: AsyncSession,
        *,
        user_id: uuid.UUID,
        user_role: str,
        payload: UploadPresignRequest,
        storage: ObjectStorageBackend,
        settings: Settings,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> UploadPresignResponse:
        """Create attachment row under quarantine prefix and return presigned PUT URL."""
        await set_actor_rls(session, user_id=user_id, role=user_role)

        # Verify declared extension does not contradict declared MIME type
        raw_ext = Path(payload.filename).suffix.lower()
        allowed_exts = _ALLOWED_EXTENSIONS_BY_MIME[payload.mime_type]
        if raw_ext and raw_ext not in allowed_exts:
            raise ValidationError(
                "Filename extension does not match declared MIME type.",
                code="EXTENSION_MIME_MISMATCH",
            )

        entity_id = payload.entity_id or uuid.uuid4()
        if payload.entity_type == "project" and payload.entity_id is not None:
            proj = (
                await session.execute(
                    select(Project).where(
                        Project.id == payload.entity_id,
                        Project.deleted_at.is_(None),
                    )
                )
            ).scalar_one_or_none()
            if proj is None:
                raise NotFoundError("Target project not found.", code="PROJECT_NOT_FOUND")
            cp = (
                await session.execute(
                    select(ClientProfile).where(ClientProfile.id == proj.client_id)
                )
            ).scalar_one()
            if cp.user_id != user_id and user_role != "admin":
                raise ForbiddenError("You do not own the target project.", code="PROJECT_FORBIDDEN")

        upload_id = uuid.uuid4()
        safe_name = normalize_filename(
            payload.filename, fallback_ext=_EXTENSION_BY_MIME[payload.mime_type]
        )
        quarantine_key = f"quarantine/{user_id}/{upload_id}/{safe_name}"
        bucket = settings.s3_uploads_bucket

        att = DocumentAttachment(
            id=upload_id,
            uploader_user_id=user_id,
            entity_type=payload.entity_type,
            entity_id=entity_id,
            storage_bucket=bucket,
            object_key=quarantine_key,
            quarantine_key=quarantine_key,
            original_filename=safe_name,
            mime_type=payload.mime_type,
            size_bytes=payload.size_bytes,
            sha256_checksum="0" * 64,
            scan_status="pending",
            is_public=False,
        )
        session.add(att)
        await session.flush()
        await session.refresh(att)

        await record_audit_log(
            session,
            actor_user_id=user_id,
            actor_role=user_role,
            action="upload.presigned",
            entity_type="document_attachment",
            entity_id=att.id,
            request_id=request_id,
            ip_address=ip_address,
            after_state={
                "entity_type": att.entity_type,
                "quarantine_key": quarantine_key,
                "scan_status": "pending",
            },
        )
        await session.commit()

        upload_url = await storage.generate_presigned_put(
            bucket=bucket,
            key=quarantine_key,
            content_type=payload.mime_type,
            expires_in=settings.s3_presign_put_expire_seconds,
        )
        return UploadPresignResponse(
            upload_id=att.id,
            storage_bucket=bucket,
            object_key=quarantine_key,
            upload_url=upload_url,
            required_headers={
                "Content-Type": payload.mime_type,
                "x-amz-server-side-encryption": "AES256",
            },
            expires_in_seconds=settings.s3_presign_put_expire_seconds,
            scan_status=att.scan_status,
        )

    async def complete_upload(
        self,
        session: AsyncSession,
        *,
        upload_id: uuid.UUID,
        payload: UploadCompleteRequest,
        user_id: uuid.UUID,
        user_role: str,
        storage: ObjectStorageBackend,
        settings: Settings,
        scan_dispatcher: Callable[[uuid.UUID], Any],
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> UploadStatusResponse:
        """Verify quarantined object presence/hash, set scanning status, and dispatch."""
        await set_actor_rls(session, user_id=user_id, role=user_role)
        att = (
            await session.execute(
                select(DocumentAttachment)
                .where(DocumentAttachment.id == upload_id, DocumentAttachment.deleted_at.is_(None))
                .with_for_update()
            )
        ).scalar_one_or_none()
        if att is None:
            raise NotFoundError("Upload record not found.", code="UPLOAD_NOT_FOUND")
        if att.uploader_user_id != user_id and user_role != "admin":
            raise ForbiddenError("You do not own this upload.", code="UPLOAD_FORBIDDEN")

        if att.scan_status in {"clean", "infected"}:
            return self._to_status_response(att)

        q_key = att.quarantine_key or att.object_key
        head = await storage.head_object(bucket=att.storage_bucket, key=q_key)
        max_bytes = (
            settings.upload_max_pdf_bytes
            if att.mime_type == "application/pdf"
            else settings.upload_max_image_bytes
        )
        if head.size_bytes <= 0 or head.size_bytes > max_bytes:
            await storage.delete_object(bucket=att.storage_bucket, key=q_key)
            att.scan_status = "failed"
            att.scan_details = "Object size failed independent verification."
            att.scanned_at = datetime.now(UTC)
            await session.flush()
            await session.refresh(att)
            await session.commit()
            raise ValidationError(
                "Uploaded object size failed validation.",
                code="UPLOAD_SIZE_INVALID",
            )

        raw_bytes = await storage.get_object_bytes(bucket=att.storage_bucket, key=q_key)
        actual_sha256 = hashlib.sha256(raw_bytes).hexdigest()
        if payload.expected_sha256 and payload.expected_sha256.lower() != actual_sha256:
            await storage.delete_object(bucket=att.storage_bucket, key=q_key)
            att.scan_status = "failed"
            att.scan_details = "SHA-256 checksum mismatch."
            att.scanned_at = datetime.now(UTC)
            await session.flush()
            await session.refresh(att)
            await session.commit()
            raise ValidationError("Checksum verification failed.", code="CHECKSUM_MISMATCH")

        att.size_bytes = len(raw_bytes)
        att.sha256_checksum = actual_sha256
        att.scan_status = "scanning"
        await session.flush()
        await session.refresh(att)

        await record_audit_log(
            session,
            actor_user_id=user_id,
            actor_role=user_role,
            action="upload.completed_queued_scan",
            entity_type="document_attachment",
            entity_id=att.id,
            request_id=request_id,
            ip_address=ip_address,
            after_state={"size_bytes": att.size_bytes, "scan_status": "scanning"},
        )
        await session.commit()

        # Dispatch asynchronous scan after DB commit so worker sees committed scanning row
        scan_dispatcher(att.id)

        # Re-read under RLS if eager execution updated status synchronously
        await set_actor_rls(session, user_id=user_id, role=user_role)
        refreshed = (
            await session.execute(
                select(DocumentAttachment).where(DocumentAttachment.id == upload_id)
            )
        ).scalar_one()
        return self._to_status_response(refreshed)

    async def _authorize_view(
        self,
        session: AsyncSession,
        *,
        upload_id: uuid.UUID,
        viewer_user_id: uuid.UUID,
        viewer_role: str,
        viewer_permissions: frozenset[str],
    ) -> DocumentAttachment:
        await set_actor_rls(session, user_id=viewer_user_id, role=viewer_role)
        att = (
            await session.execute(
                select(DocumentAttachment).where(
                    DocumentAttachment.id == upload_id,
                    DocumentAttachment.deleted_at.is_(None),
                )
            )
        ).scalar_one_or_none()
        if att is None:
            raise NotFoundError("Upload not found.", code="UPLOAD_NOT_FOUND")

        is_owner = att.uploader_user_id == viewer_user_id
        is_moderator = viewer_role == "admin" and (
            "projects:moderate" in viewer_permissions or "platform:configure" in viewer_permissions
        )
        if is_owner or is_moderator:
            return att

        if att.entity_type == "project" and att.scan_status == "clean":
            proj = (
                await session.execute(
                    select(Project).where(
                        Project.id == att.entity_id,
                        Project.status == "open",
                        Project.moderation_status == "approved",
                        Project.deleted_at.is_(None),
                    )
                )
            ).scalar_one_or_none()
            if proj is not None:
                return att

        if att.entity_type == "milestone_submission" and att.scan_status == "clean":
            contract_client_uid = (
                await session.execute(
                    select(ClientProfile.user_id)
                    .join(Contract, Contract.client_id == ClientProfile.id)
                    .join(Milestone, Milestone.contract_id == Contract.id)
                    .join(MilestoneSubmission, MilestoneSubmission.milestone_id == Milestone.id)
                    .where(MilestoneSubmission.id == att.entity_id)
                )
            ).scalar_one_or_none()
            if contract_client_uid == viewer_user_id:
                return att

        raise ForbiddenError(
            "You are not authorized to access this upload.", code="UPLOAD_FORBIDDEN"
        )

    async def get_status(
        self,
        session: AsyncSession,
        *,
        upload_id: uuid.UUID,
        viewer_user_id: uuid.UUID,
        viewer_role: str,
        viewer_permissions: frozenset[str],
    ) -> UploadStatusResponse:
        """Return authoritative malware scan status for authorized user."""
        att = await self._authorize_view(
            session,
            upload_id=upload_id,
            viewer_user_id=viewer_user_id,
            viewer_role=viewer_role,
            viewer_permissions=viewer_permissions,
        )
        return self._to_status_response(att)

    async def get_download_url(
        self,
        session: AsyncSession,
        *,
        upload_id: uuid.UUID,
        viewer_user_id: uuid.UUID,
        viewer_role: str,
        viewer_permissions: frozenset[str],
        storage: ObjectStorageBackend,
        settings: Settings,
    ) -> UploadDownloadResponse:
        """Issue presigned GET ONLY for authorized users AND scan_status == 'clean'."""
        att = await self._authorize_view(
            session,
            upload_id=upload_id,
            viewer_user_id=viewer_user_id,
            viewer_role=viewer_role,
            viewer_permissions=viewer_permissions,
        )
        if att.scan_status != "clean" or not att.clean_key:
            raise ForbiddenError(
                f"File download blocked while scan status is '{att.scan_status}'.",
                code="UPLOAD_NOT_CLEAN",
            )

        url = await storage.generate_presigned_get(
            bucket=att.storage_bucket,
            key=att.clean_key,
            expires_in=settings.s3_presign_get_expire_seconds,
            filename=att.original_filename,
            content_type=att.mime_type,
        )
        return UploadDownloadResponse(
            upload_id=att.id,
            download_url=url,
            expires_in_seconds=settings.s3_presign_get_expire_seconds,
            original_filename=att.original_filename,
            mime_type=att.mime_type,
        )

    async def get_processed_preview_url(
        self,
        session: AsyncSession,
        *,
        upload_id: uuid.UUID,
        viewer_user_id: uuid.UUID,
        viewer_role: str,
        viewer_permissions: frozenset[str],
        storage: ObjectStorageBackend,
        settings: Settings,
    ) -> UploadDownloadResponse:
        """Issue short-lived presigned GET strictly for server-watermarked processed images."""
        att = await self._authorize_view(
            session,
            upload_id=upload_id,
            viewer_user_id=viewer_user_id,
            viewer_role=viewer_role,
            viewer_permissions=viewer_permissions,
        )
        if att.scan_status != "clean" or not att.watermark_applied or not att.processed_key:
            raise ForbiddenError(
                "Watermarked processed preview is unavailable for this upload.",
                code="PROCESSED_PREVIEW_UNAVAILABLE",
            )

        url = await storage.generate_presigned_get(
            bucket=att.storage_bucket,
            key=att.processed_key,
            expires_in=settings.s3_presign_get_expire_seconds,
            filename=f"preview-{att.original_filename}",
            content_type=att.mime_type,
        )
        return UploadDownloadResponse(
            upload_id=att.id,
            download_url=url,
            expires_in_seconds=settings.s3_presign_get_expire_seconds,
            original_filename=att.original_filename,
            mime_type=att.mime_type,
        )

    async def delete_upload(
        self,
        session: AsyncSession,
        *,
        upload_id: uuid.UUID,
        user_id: uuid.UUID,
        user_role: str,
        storage: ObjectStorageBackend,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> None:
        """Soft-delete owned attachment metadata and purge associated S3 keys."""
        await set_actor_rls(session, user_id=user_id, role=user_role)
        att = (
            await session.execute(
                select(DocumentAttachment)
                .where(DocumentAttachment.id == upload_id, DocumentAttachment.deleted_at.is_(None))
                .with_for_update()
            )
        ).scalar_one_or_none()
        if att is None:
            raise NotFoundError("Upload not found.", code="UPLOAD_NOT_FOUND")
        if att.uploader_user_id != user_id and user_role != "admin":
            raise ForbiddenError("You do not own this upload.", code="UPLOAD_FORBIDDEN")

        att.deleted_at = datetime.now(UTC)
        keys = {
            k for k in (att.object_key, att.quarantine_key, att.clean_key, att.processed_key) if k
        }
        await session.flush()
        await record_audit_log(
            session,
            actor_user_id=user_id,
            actor_role=user_role,
            action="upload.deleted",
            entity_type="document_attachment",
            entity_id=att.id,
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.commit()

        for key in keys:
            await storage.delete_object(bucket=att.storage_bucket, key=key)
