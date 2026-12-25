"""Strict Pydantic schemas for immutable contract viewing, milestones, and submissions."""

import uuid
from datetime import datetime
from typing import Any

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator

from app.schemas.profiles import AttachmentSummaryResponse, sanitize_clean_text


class StrictExecutionRequest(BaseModel):
    """Base strict write schema forbidding unexpected fields."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, populate_by_name=True)


class MilestoneSubmitRequest(StrictExecutionRequest):
    """Freelancer deliverable submission with clean evidence attachment IDs."""

    summary: str = Field(min_length=10, max_length=4000)
    evidence_attachment_ids: list[uuid.UUID] = Field(default_factory=list, max_length=10)

    @field_validator("summary")
    @classmethod
    def clean_summary(cls, value: str) -> str:
        cleaned = sanitize_clean_text(value)
        if not cleaned or len(cleaned) < 10:
            raise ValueError("Submission summary must contain at least 10 readable characters.")
        return cleaned


class MilestoneApproveRequest(StrictExecutionRequest):
    """Client milestone acceptance payload."""

    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("notes")
    @classmethod
    def clean_notes(cls, value: str | None) -> str | None:
        return sanitize_clean_text(value)


class MilestoneReworkRequest(StrictExecutionRequest):
    """Client milestone rework request requiring an explicit reason."""

    reason: str = Field(
        min_length=5,
        max_length=2000,
        validation_alias=AliasChoices("reason", "notes"),
    )

    @field_validator("reason")
    @classmethod
    def clean_reason(cls, value: str) -> str:
        cleaned = sanitize_clean_text(value)
        if not cleaned or len(cleaned) < 5:
            raise ValueError("Rework reason must contain at least 5 readable characters.")
        return cleaned


class MilestoneSubmissionOut(BaseModel):
    """Deliverable submission cycle and review feedback."""

    id: uuid.UUID
    milestone_id: uuid.UUID
    submission_no: int
    summary: str
    status: str
    review_notes: str | None
    reviewed_at: datetime | None
    evidence_attachments: list[AttachmentSummaryResponse] = Field(default_factory=list)
    created_at: datetime


class MilestoneOut(BaseModel):
    """Contract milestone with full submission revision history (non-financial)."""

    id: uuid.UUID
    contract_id: uuid.UUID
    sequence_no: int
    title: str
    description: str | None
    due_at: datetime | None
    status: str
    funded_at: datetime | None
    approved_at: datetime | None
    released_at: datetime | None
    submissions: list[MilestoneSubmissionOut] = Field(default_factory=list)


class ContractExecutionDetailOut(BaseModel):
    """Execution bundle for Screen 10 (Assignment + Non-Financial Contract + Milestones)."""

    assignment_id: uuid.UUID
    assignment_status: str
    project_id: uuid.UUID
    project_ref: str
    project_title: str
    freelancer_id: uuid.UUID
    freelancer_name: str
    freelancer_headline: str
    client_id: uuid.UUID
    client_name: str
    contract_id: uuid.UUID
    contract_number: str
    contract_status: str
    terms_snapshot: dict[str, Any]
    contract_created_at: datetime
    milestones: list[MilestoneOut] = Field(default_factory=list)
