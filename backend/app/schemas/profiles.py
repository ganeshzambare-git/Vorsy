"""Pydantic schemas for client/freelancer profiles, privacy, skills, and portfolio."""

import re
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal
from urllib.parse import urlparse

import nh3
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

GSTIN_REGEX = re.compile(r"^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$")
INDIAN_PIN_REGEX = re.compile(r"^[1-9][0-9]{5}$")
COUNTRY_CODE_REGEX = re.compile(r"^[A-Z]{2}$")
CURRENCY_REGEX = re.compile(r"^[A-Z]{3}$")


def sanitize_clean_text(value: str | None) -> str | None:
    """Strip unsafe HTML tags/attributes while preserving plain readable text."""
    if value is None:
        return None
    cleaned = nh3.clean(value, tags={"b", "strong", "i", "em", "p", "ul", "ol", "li", "br"})
    return cleaned.strip()


def validate_safe_http_url(value: str | None) -> str | None:
    """Allow only absolute http:// or https:// URLs, blocking javascript:/data:/file: schemes."""
    if value is None:
        return None
    trimmed = value.strip()
    if not trimmed:
        return None
    parsed = urlparse(trimmed)
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        raise ValueError("URL must be a valid http:// or https:// address.")
    return trimmed


class StrictProfileRequest(BaseModel):
    """Base strict schema forbidding unexpected fields."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ClientProfileWriteRequest(StrictProfileRequest):
    """Create or update client profile."""

    display_name: str = Field(min_length=2, max_length=150)
    company_name: str | None = Field(default=None, max_length=150)
    contact_person: str | None = Field(default=None, max_length=150)
    client_type: Literal["individual", "business", "agency"] = "individual"
    business_type: str | None = Field(default=None, max_length=64)
    bio: str | None = Field(default=None, max_length=2000)
    country_code: str = Field(default="IN", min_length=2, max_length=2)
    region_state: str | None = Field(default=None, max_length=100)
    city: str | None = Field(default=None, max_length=100)
    postal_code: str | None = Field(default=None, max_length=20)
    business_address: str | None = Field(default=None, max_length=500)
    website_url: str | None = Field(default=None, max_length=500)
    gstin: str | None = Field(default=None, max_length=20)
    avatar_attachment_id: uuid.UUID | None = None

    @field_validator("country_code")
    @classmethod
    def validate_country_code(cls, value: str) -> str:
        upper = value.strip().upper()
        if not COUNTRY_CODE_REGEX.match(upper):
            raise ValueError("Country code must be a 2-letter ISO 3166-1 code.")
        return upper

    @field_validator("bio")
    @classmethod
    def sanitize_bio(cls, value: str | None) -> str | None:
        return sanitize_clean_text(value)

    @field_validator("website_url")
    @classmethod
    def validate_website(cls, value: str | None) -> str | None:
        return validate_safe_http_url(value)

    @field_validator("gstin")
    @classmethod
    def validate_gstin(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        normalized = re.sub(r"\s+", "", value.strip().upper())
        if not GSTIN_REGEX.match(normalized):
            raise ValueError("Enter a valid 15-character Indian GSTIN.")
        return normalized

    @model_validator(mode="after")
    def validate_postal_for_india(self) -> "ClientProfileWriteRequest":
        if (
            self.postal_code
            and self.country_code == "IN"
            and not INDIAN_PIN_REGEX.match(self.postal_code.strip())
        ):
            raise ValueError("Enter a valid 6-digit Indian PIN code.")
        return self


class ClientPrivacyUpdateRequest(StrictProfileRequest):
    """Update client application-stage contact sharing preferences."""

    share_phone_on_apply: bool
    share_address_on_apply: bool


class ClientProfileResponse(BaseModel):
    """Authenticated client profile response."""

    id: uuid.UUID
    user_id: uuid.UUID
    display_name: str
    company_name: str | None
    contact_person: str | None
    email: str | None
    phone_e164: str | None
    client_type: str
    business_type: str | None
    bio: str | None
    country_code: str
    region_state: str | None
    city: str | None
    postal_code: str | None
    business_address: str | None
    website_url: str | None
    gstin_masked: str | None
    tax_id_type: str | None
    tax_id_last4: str | None
    gstin_verification_status: str
    avatar_attachment_id: uuid.UUID | None
    verification_status: str
    share_phone_on_apply: bool
    share_address_on_apply: bool
    avg_rating: Decimal
    total_reviews: int
    created_at: datetime
    updated_at: datetime


class FreelancerProfileWriteRequest(StrictProfileRequest):
    """Create or update freelancer profile and primary service location (no rates/pricing)."""

    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    headline: str = Field(min_length=4, max_length=160)
    bio: str | None = Field(default=None, max_length=4000)
    primary_category_id: uuid.UUID | None = None
    experience_years: int = Field(default=0, ge=0, le=70)
    availability_status: Literal["available", "limited", "unavailable"] = "available"
    country_code: str = Field(default="IN", min_length=2, max_length=2)
    region_state: str | None = Field(default=None, max_length=100)
    city: str | None = Field(default=None, max_length=100)
    postal_code: str | None = Field(default=None, max_length=20)
    service_radius_km: int | None = Field(default=None, ge=0, le=5000)
    is_remote: bool = True
    avatar_attachment_id: uuid.UUID | None = None

    @field_validator("bio")
    @classmethod
    def sanitize_bio(cls, value: str | None) -> str | None:
        return sanitize_clean_text(value)

    @field_validator("country_code")
    @classmethod
    def validate_country(cls, value: str) -> str:
        upper = value.strip().upper()
        if not COUNTRY_CODE_REGEX.match(upper):
            raise ValueError("Country code must be a 2-letter ISO 3166-1 code.")
        return upper

    @model_validator(mode="after")
    def validate_postal_for_india(self) -> "FreelancerProfileWriteRequest":
        if (
            self.postal_code
            and self.country_code == "IN"
            and not INDIAN_PIN_REGEX.match(self.postal_code.strip())
        ):
            raise ValueError("Enter a valid 6-digit Indian PIN code.")
        return self


class FreelancerProfileResponse(BaseModel):
    """Freelancer profile projection (strictly excludes financial/payout fields)."""

    id: uuid.UUID
    user_id: uuid.UUID
    full_name: str
    headline: str
    bio: str | None
    primary_category_id: uuid.UUID | None
    worker_specialization: str | None = None
    specialization_locked: bool = True
    experience_years: int
    availability_status: str
    kyc_status: str
    avatar_attachment_id: uuid.UUID | None
    country_code: str
    region_state: str | None
    city: str | None
    postal_code: str | None
    service_radius_km: int | None
    is_remote: bool
    avg_rating: Decimal
    total_reviews: int
    completed_contracts_count: int
    created_at: datetime
    updated_at: datetime


class FreelancerSkillInput(StrictProfileRequest):
    """Single skill assignment for a freelancer profile."""

    skill_id: uuid.UUID | None = None
    name: str | None = Field(default=None, min_length=2, max_length=100)
    category_id: uuid.UUID | None = None
    proficiency: Literal["beginner", "intermediate", "advanced", "expert"] = "intermediate"
    years_experience: int = Field(default=0, ge=0, le=70)

    @model_validator(mode="after")
    def require_id_or_name(self) -> "FreelancerSkillInput":
        if self.skill_id is None and not self.name:
            raise ValueError("Provide either skill_id or skill name.")
        return self


class FreelancerSkillsUpdateRequest(StrictProfileRequest):
    """Replace full freelancer skills list."""

    skills: list[FreelancerSkillInput] = Field(max_length=50)


class FreelancerSkillResponse(BaseModel):
    """Persisted freelancer skill."""

    skill_id: uuid.UUID
    slug: str
    name: str
    category_id: uuid.UUID | None
    proficiency: str
    years_experience: int


class AttachmentSummaryResponse(BaseModel):
    """Authoritative scan-aware attachment projection."""

    id: uuid.UUID
    original_filename: str
    mime_type: str
    size_bytes: int
    scan_status: str
    is_downloadable: bool
    watermark_applied: bool = False
    sponsor_co_branded: bool = False
    processed_preview_available: bool = False
    width: int | None = None
    height: int | None = None
    scanned_at: datetime | None = None


class PortfolioItemWriteRequest(StrictProfileRequest):
    """Create or update a freelancer portfolio item."""

    title: str = Field(min_length=3, max_length=160)
    description: str = Field(min_length=10, max_length=3000)
    category_id: uuid.UUID | None = None
    external_url: str | None = Field(default=None, max_length=500)
    cover_attachment_id: uuid.UUID | None = None
    supporting_attachment_ids: list[uuid.UUID] = Field(default_factory=list, max_length=10)
    display_order: int = Field(default=0, ge=0, le=1000)
    is_published: bool = True

    @field_validator("description")
    @classmethod
    def sanitize_desc(cls, value: str) -> str:
        cleaned = sanitize_clean_text(value)
        if not cleaned or len(cleaned) < 10:
            raise ValueError("Description must contain at least 10 readable characters.")
        return cleaned

    @field_validator("external_url")
    @classmethod
    def check_url(cls, value: str | None) -> str | None:
        return validate_safe_http_url(value)


class PortfolioItemResponse(BaseModel):
    """Freelancer portfolio item with authoritative attachment scan status."""

    id: uuid.UUID
    freelancer_id: uuid.UUID
    category_id: uuid.UUID | None
    title: str
    description: str
    external_url: str | None
    cover_attachment_id: uuid.UUID | None
    display_order: int
    is_published: bool
    attachments: list[AttachmentSummaryResponse]
    has_unscanned_or_unsafe_files: bool
    created_at: datetime
    updated_at: datetime
