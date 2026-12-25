"""Pydantic schemas for presigned quarantine uploads, scan status, and downloads."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

AllowedMimeType = Literal["image/jpeg", "image/png", "image/webp", "application/pdf"]
AllowedEntityType = Literal[
    "project",
    "portfolio",
    "application",
    "milestone_submission",
    "dispute",
    "kyc_verification",
]

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_PDF_BYTES = 15 * 1024 * 1024


class StrictUploadRequest(BaseModel):
    """Base strict upload schema rejecting unknown fields."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class UploadPresignRequest(StrictUploadRequest):
    """Request a short-lived private S3 presigned PUT URL under the quarantine prefix."""

    entity_type: AllowedEntityType
    entity_id: uuid.UUID | None = None
    filename: str = Field(min_length=1, max_length=255)
    mime_type: AllowedMimeType
    size_bytes: int = Field(gt=0, le=MAX_PDF_BYTES)
    is_public: bool = False

    @model_validator(mode="after")
    def validate_declared_size(self) -> "UploadPresignRequest":
        if self.mime_type != "application/pdf" and self.size_bytes > MAX_IMAGE_BYTES:
            raise ValueError("Image uploads cannot exceed 10 MB.")
        return self


class UploadPresignResponse(BaseModel):
    """Presigned upload instructions pointing strictly to private quarantine storage."""

    upload_id: uuid.UUID
    storage_bucket: str
    object_key: str
    upload_url: str
    method: Literal["PUT"] = "PUT"
    required_headers: dict[str, str]
    expires_in_seconds: int
    scan_status: str


class UploadCompleteRequest(StrictUploadRequest):
    """Notify backend that bytes were uploaded to quarantine for inspection & scanning."""

    expected_sha256: str | None = Field(default=None, pattern=r"^[a-fA-F0-9]{64}$")


class UploadStatusResponse(BaseModel):
    """Authoritative server-verified upload metadata and scan status."""

    id: uuid.UUID
    entity_type: str
    entity_id: uuid.UUID
    original_filename: str
    mime_type: str
    size_bytes: int
    sha256_checksum: str
    scan_status: str
    is_downloadable: bool
    watermark_applied: bool = False
    sponsor_co_branded: bool = False
    processed_preview_available: bool = False
    width: int | None = None
    height: int | None = None
    scan_details: str | None = None
    scanned_at: datetime | None = None
    created_at: datetime


class UploadDownloadResponse(BaseModel):
    """Authorized short-lived presigned GET response for CLEAN files only."""

    upload_id: uuid.UUID
    download_url: str
    expires_in_seconds: int
    original_filename: str
    mime_type: str
