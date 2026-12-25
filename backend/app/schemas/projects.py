"""Strict Pydantic schemas for the 8-step project wizard, drafts, milestones, and submission."""

import re
import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.profiles import AttachmentSummaryResponse, sanitize_clean_text

INDIAN_PIN_REGEX = re.compile(r"^[1-9][0-9]{5}$")
COUNTRY_REGEX = re.compile(r"^[A-Z]{2}$")
CURRENCY_REGEX = re.compile(r"^[A-Z]{3}$")


class StrictProjectRequest(BaseModel):
    """Base strict write schema forbidding unexpected parameters."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ProjectCreateDraftRequest(StrictProjectRequest):
    """Initialize a new client project draft."""

    title: str = Field(min_length=5, max_length=200)
    category_id: uuid.UUID
    subcategory_id: uuid.UUID | None = None
    service_mode: Literal["remote", "onsite", "hybrid"] = "onsite"
    description: str | None = Field(default=None, max_length=10000)
    required_workers: int = Field(default=1, ge=1, le=100)

    @field_validator("description")
    @classmethod
    def clean_desc(cls, value: str | None) -> str | None:
        return sanitize_clean_text(value)


class Step1BasicsPayload(StrictProjectRequest):
    """Wizard Step 1: Project Basics."""

    title: str = Field(min_length=5, max_length=200)
    category_id: uuid.UUID
    subcategory_id: uuid.UUID | None = None
    service_mode: Literal["remote", "onsite", "hybrid"]
    required_workers: int = Field(default=1, ge=1, le=100)
    expected_version: int | None = Field(default=None, ge=1)


class Step2DescriptionPayload(StrictProjectRequest):
    """Wizard Step 2: Description, Scope & Objectives."""

    description: str = Field(min_length=20, max_length=10000)
    scope_of_work: str = Field(min_length=10, max_length=10000)
    objectives: str | None = Field(default=None, max_length=5000)
    expected_version: int | None = Field(default=None, ge=1)

    @field_validator("description", "scope_of_work")
    @classmethod
    def clean_required_html(cls, value: str) -> str:
        cleaned = sanitize_clean_text(value)
        if not cleaned or len(cleaned) < 10:
            raise ValueError("Field must contain readable text after sanitization.")
        return cleaned

    @field_validator("objectives")
    @classmethod
    def clean_optional_html(cls, value: str | None) -> str | None:
        return sanitize_clean_text(value)


class Step3LocationPayload(StrictProjectRequest):
    """Wizard Step 3: Location & Pin Confirmation."""

    country_code: str = Field(default="IN", min_length=2, max_length=2)
    address_line: str = Field(min_length=5, max_length=500)
    city: str = Field(min_length=2, max_length=100)
    region_state: str = Field(min_length=2, max_length=100)
    postal_code: str = Field(min_length=4, max_length=20)
    latitude: Decimal | None = Field(default=None, ge=Decimal("-90"), le=Decimal("90"))
    longitude: Decimal | None = Field(default=None, ge=Decimal("-180"), le=Decimal("180"))
    location_confirmed: bool = True
    expected_version: int | None = Field(default=None, ge=1)

    @field_validator("country_code")
    @classmethod
    def normalize_country(cls, value: str) -> str:
        upper = value.strip().upper()
        if not COUNTRY_REGEX.match(upper):
            raise ValueError("Country code must be 2 uppercase ISO letters.")
        return upper

    @model_validator(mode="after")
    def check_india_pin_and_coords(self) -> "Step3LocationPayload":
        if self.country_code == "IN" and not INDIAN_PIN_REGEX.match(self.postal_code.strip()):
            raise ValueError("Enter a valid 6-digit Indian PIN code.")
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Provide both latitude and longitude together.")
        return self


class Step4BudgetTimelinePayload(StrictProjectRequest):
    """Wizard Step 4: Timeline & Schedule (financial budgets are strictly Admin-only)."""

    estimated_start_date: date | None = None
    expected_completion_date: date | None = None
    application_deadline_at: datetime | None = None
    expected_version: int | None = Field(default=None, ge=1)

    @model_validator(mode="after")
    def validate_budget_and_dates(self) -> "Step4BudgetTimelinePayload":
        if (
            self.estimated_start_date is not None
            and self.expected_completion_date is not None
            and self.expected_completion_date < self.estimated_start_date
        ):
            raise ValueError("Expected completion date must be on or after the start date.")
        return self


class Step5SkillsPayload(StrictProjectRequest):
    """Wizard Step 5: Required Skills & Qualifications."""

    required_skills: list[str] = Field(min_length=1, max_length=30)
    experience_level: Literal["entry", "intermediate", "expert"]
    qualifications: str | None = Field(default=None, max_length=2000)
    additional_requirements: str | None = Field(default=None, max_length=2000)
    expected_version: int | None = Field(default=None, ge=1)

    @field_validator("required_skills")
    @classmethod
    def clean_skills(cls, value: list[str]) -> list[str]:
        cleaned = [item.strip() for item in value if item.strip()]
        if not cleaned:
            raise ValueError("At least one required skill is mandatory.")
        return list(dict.fromkeys(cleaned))


class DraftMilestoneInput(StrictProjectRequest):
    """Single planned deliverable milestone in Wizard Step 6 (no client-facing price)."""

    title: str = Field(min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=1000)
    due_date: date | None = None
    sequence_no: int = Field(ge=1, le=50)


class Step6MilestonesPayload(StrictProjectRequest):
    """Wizard Step 6: Planned Project Milestones."""

    milestones: list[DraftMilestoneInput] = Field(default_factory=list, max_length=30)
    expected_version: int | None = Field(default=None, ge=1)


class Step7AttachmentsPayload(StrictProjectRequest):
    """Wizard Step 7: Link Verified Project Attachments."""

    attachment_ids: list[uuid.UUID] = Field(default_factory=list, max_length=20)
    expected_version: int | None = Field(default=None, ge=1)


class Step8ReviewSubmitPayload(StrictProjectRequest):
    """Wizard Step 8: Review Acknowledgements."""

    privacy_acknowledged: bool
    terms_acknowledged: bool
    expected_version: int | None = Field(default=None, ge=1)


class ProjectFullUpdateRequest(StrictProjectRequest):
    """Full project update endpoint supporting BR-001 material-edit detection."""

    title: str | None = Field(default=None, min_length=5, max_length=200)
    category_id: uuid.UUID | None = None
    subcategory_id: uuid.UUID | None = None
    service_mode: Literal["remote", "onsite", "hybrid"] | None = None
    description: str | None = Field(default=None, min_length=20, max_length=10000)
    scope_of_work: str | None = Field(default=None, max_length=10000)
    objectives: str | None = Field(default=None, max_length=5000)
    country_code: str | None = Field(default=None, min_length=2, max_length=2)
    address_line: str | None = Field(default=None, max_length=500)
    city: str | None = Field(default=None, max_length=100)
    region_state: str | None = Field(default=None, max_length=100)
    postal_code: str | None = Field(default=None, max_length=20)
    latitude: Decimal | None = Field(default=None, ge=Decimal("-90"), le=Decimal("90"))
    longitude: Decimal | None = Field(default=None, ge=Decimal("-180"), le=Decimal("180"))
    location_confirmed: bool | None = None
    estimated_start_date: date | None = None
    expected_completion_date: date | None = None
    application_deadline_at: datetime | None = None
    required_skills: list[str] | None = None
    experience_level: Literal["entry", "intermediate", "expert"] | None = None
    qualifications: str | None = Field(default=None, max_length=2000)
    additional_requirements: str | None = Field(default=None, max_length=2000)
    draft_milestones: list[DraftMilestoneInput] | None = None
    privacy_acknowledged: bool | None = None
    terms_acknowledged: bool | None = None
    required_workers: int | None = Field(default=None, ge=1, le=100)
    expected_version: int | None = Field(default=None, ge=1)

    @field_validator("description", "scope_of_work", "objectives")
    @classmethod
    def clean_rich_text(cls, value: str | None) -> str | None:
        return sanitize_clean_text(value)


class ProjectSubmitRequest(StrictProjectRequest):
    """Explicit project submission payload."""

    privacy_acknowledged: bool | None = None
    terms_acknowledged: bool | None = None
    required_workers: int | None = Field(default=None, ge=1, le=100)
    expected_version: int | None = Field(default=None, ge=1)


class ProjectClientContactResponse(BaseModel):
    """Privacy-enforced client contact projection."""

    display_name: str
    company_name: str | None
    city: str | None
    region_state: str | None
    country_code: str
    share_phone_on_apply: bool
    share_address_on_apply: bool
    email: str | None = None
    phone_e164: str | None = None
    business_address: str | None = None


class ProjectResponse(BaseModel):
    """Full project representation for owner, reviewer, or authorized viewer."""

    id: uuid.UUID
    project_ref: str
    client_id: uuid.UUID
    category_id: uuid.UUID
    subcategory_id: uuid.UUID | None
    title: str
    description: str
    scope_of_work: str | None
    objectives: str | None
    service_mode: str
    country_code: str
    region_state: str | None
    city: str | None
    postal_code: str | None
    address_line: str | None
    latitude: Decimal | None
    longitude: Decimal | None
    location_confirmed: bool
    estimated_start_date: date | None
    expected_completion_date: date | None
    application_deadline_at: datetime | None
    required_skills: list[str]
    experience_level: str | None
    qualifications: str | None
    additional_requirements: str | None
    draft_milestones: list[dict[str, object]]
    completed_steps: list[int]
    privacy_acknowledged: bool
    terms_acknowledged: bool
    lifecycle_status: str
    status: str
    moderation_status: str
    submitted_at: datetime | None
    published_at: datetime | None
    required_workers: int = 1
    filled_workers: int = 0
    available_workers: int = 1
    staffing_status: str = "OPEN"
    version: int
    attachments: list[AttachmentSummaryResponse] = Field(default_factory=list)
    client_contact: ProjectClientContactResponse | None = None
    latest_moderation_note: str | None = None
    reverted_to_review: bool = False
    assigned_reviewer_id: uuid.UUID | None = None
    assigned_reviewer_name: str | None = None
    assigned_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class ProjectStatusResponse(BaseModel):
    """Lightweight project lifecycle & step completion response."""

    id: uuid.UUID
    project_ref: str
    lifecycle_status: str
    status: str
    moderation_status: str
    completed_steps: list[int]
    submitted_at: datetime | None
    published_at: datetime | None
    required_workers: int = 1
    filled_workers: int = 0
    available_workers: int = 1
    staffing_status: str = "OPEN"
    version: int
    latest_moderation_note: str | None = None


class ProjectListResponse(BaseModel):
    """Paginated project list with lifecycle metrics for dashboards."""

    items: list[ProjectResponse]
    total: int
    page: int
    page_size: int
    counts_by_status: dict[str, int]
