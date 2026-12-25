"""Public project discovery DTOs excluding all private client PII and moderation metadata."""

import uuid
from datetime import date, datetime

from pydantic import BaseModel, Field

from app.schemas.profiles import AttachmentSummaryResponse


class ProjectPublicOut(BaseModel):
    """Sanitized public marketplace summary DTO (never exposes private client contact)."""

    id: uuid.UUID
    project_ref: str
    title: str
    description_excerpt: str
    category_id: uuid.UUID
    category_name: str
    service_mode: str
    country_code: str
    region_state: str | None
    city: str | None
    postal_code: str | None
    experience_level: str | None
    required_skills: list[str]
    required_workers: int
    filled_workers: int
    available_workers: int
    staffing_status: str
    published_at: datetime | None
    application_deadline_at: datetime | None
    client_display_name: str


class ProjectPublicDetailOut(ProjectPublicOut):
    """Publicly viewable project detail page DTO for Screen 08 (zero private contact PII)."""

    description: str
    scope_of_work: str | None
    objectives: str | None
    qualifications: str | None
    additional_requirements: str | None
    estimated_start_date: date | None
    expected_completion_date: date | None
    attachments: list[AttachmentSummaryResponse] = Field(default_factory=list)


class ProjectPublicListResponse(BaseModel):
    """Paginated public project discovery list."""

    items: list[ProjectPublicOut]
    total: int
    page: int
    page_size: int
    total_pages: int
