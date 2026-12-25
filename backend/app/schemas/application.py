"""Strict schemas for freelancer applications, contact reveal (BR-004), and multi-worker hiring."""

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator

from app.schemas.profiles import sanitize_clean_text

MAX_APPLICATION_AMOUNT_MINOR = 100_000_000_000


class StrictApplicationRequest(BaseModel):
    """Base strict write schema rejecting unexpected request properties."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, populate_by_name=True)


class ApplicationCreateRequest(StrictApplicationRequest):
    """Freelancer proposal submission payload (excludes pricing/financial terms)."""

    cover_letter: str = Field(
        min_length=20,
        max_length=4000,
        validation_alias=AliasChoices("cover_letter", "cover_message"),
    )
    estimated_days: int = Field(default=14, ge=1, le=3650)
    availability_note: str | None = Field(default=None, max_length=1000)

    @field_validator("cover_letter")
    @classmethod
    def clean_cover_letter(cls, value: str) -> str:
        cleaned = sanitize_clean_text(value)
        if not cleaned or len(cleaned) < 20:
            raise ValueError("Cover letter must contain at least 20 readable characters.")
        return cleaned

    @field_validator("availability_note")
    @classmethod
    def clean_availability(cls, value: str | None) -> str | None:
        return sanitize_clean_text(value)


class AcceptApplicationRequest(StrictApplicationRequest):
    """Client acceptance request that freezes contract terms atomically."""

    terms_notes: str | None = Field(default=None, max_length=2000)
    expected_project_version: int | None = Field(default=None, ge=1)

    @field_validator("terms_notes")
    @classmethod
    def clean_terms(cls, value: str | None) -> str | None:
        return sanitize_clean_text(value)


class RejectApplicationRequest(StrictApplicationRequest):
    """Client rejection request with optional note."""

    reason: str | None = Field(default=None, max_length=1000)


class ApplicationResponse(BaseModel):
    """Application view combining proposal terms and safe applicant summary."""

    id: uuid.UUID
    project_id: uuid.UUID
    project_ref: str
    project_title: str
    freelancer_id: uuid.UUID
    freelancer_name: str
    freelancer_headline: str
    freelancer_city: str | None
    freelancer_experience_years: int
    freelancer_rating: str
    freelancer_skills: list[str]
    cover_letter: str
    estimated_days: int
    availability_note: str | None
    status: str
    submitted_at: datetime
    reviewed_at: datetime | None
    assignment_id: uuid.UUID | None = None
    contract_id: uuid.UUID | None = None


class ClientProjectApplicantsResponse(BaseModel):
    """Applicant review list + authoritative worker capacity metrics for Screen 09."""

    project_id: uuid.UUID
    project_ref: str
    project_title: str
    required_workers: int
    filled_workers: int
    available_workers: int
    staffing_status: Literal["OPEN", "PARTIALLY_FILLED", "FULLY_STAFFED"]
    project_version: int
    items: list[ApplicationResponse]


class ContactRevealResponse(BaseModel):
    """Privacy-enforced immediate client contact reveal payload (BR-004)."""

    application_id: uuid.UUID
    project_id: uuid.UUID
    project_ref: str
    client_display_name: str
    company_name: str | None
    city: str | None
    region_state: str | None
    country_code: str
    share_phone_on_apply: bool
    share_address_on_apply: bool
    email: str | None = None
    phone_e164: str | None = None
    business_address: str | None = None
    revealed_fields: list[str]
    logged_at: datetime


class AssignmentSummaryOut(BaseModel):
    """Created project assignment summary."""

    id: uuid.UUID
    project_id: uuid.UUID
    application_id: uuid.UUID | None
    freelancer_id: uuid.UUID
    status: str
    accepted_at: datetime | None


class ContractSummaryOut(BaseModel):
    """Immutable service contract summary created on hire."""

    id: uuid.UUID
    contract_number: str
    project_id: uuid.UUID
    assignment_id: uuid.UUID
    title: str
    total_amount_minor: int
    currency_code: str
    platform_fee_bps: int
    status: str
    terms_snapshot: dict[str, Any]
    created_at: datetime


class ApplicationDecisionResponse(BaseModel):
    """Authoritative response after shortlisting, accepting, or rejecting an applicant."""

    application: ApplicationResponse
    assignment: AssignmentSummaryOut | None = None
    contract: ContractSummaryOut | None = None
    project_required_workers: int
    project_filled_workers: int
    project_available_workers: int
    project_staffing_status: Literal["OPEN", "PARTIALLY_FILLED", "FULLY_STAFFED"]
    project_lifecycle_status: str
    project_version: int
