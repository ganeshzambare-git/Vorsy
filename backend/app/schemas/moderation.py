"""Strict Pydantic schemas for admin project moderation queues, decisions, and audit history."""

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.projects import ProjectResponse


class StrictModerationRequest(BaseModel):
    """Base strict request schema forbidding unexpected fields."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class AdminApproveProjectRequest(StrictModerationRequest):
    """Approve an UNDER_REVIEW project into PUBLISHED."""

    notes: str | None = Field(default=None, max_length=2000)
    expected_version: int | None = Field(default=None, ge=1)


class AdminRequestChangesRequest(StrictModerationRequest):
    """Send project back to client with structured required change notes."""

    reason_code: str = Field(default="CHANGES_REQUIRED", min_length=2, max_length=64)
    notes: str = Field(min_length=10, max_length=2000)
    change_items: list[str] = Field(default_factory=list, max_length=20)
    expected_version: int | None = Field(default=None, ge=1)


class AdminRejectProjectRequest(StrictModerationRequest):
    """Reject a project with mandatory documented justification."""

    reason_code: str = Field(default="POLICY_VIOLATION", min_length=2, max_length=64)
    notes: str = Field(min_length=10, max_length=2000)
    expected_version: int | None = Field(default=None, ge=1)


class AdminAssignReviewerRequest(StrictModerationRequest):
    """Assign an authorized admin reviewer to a submitted project."""

    reviewer_user_id: uuid.UUID | None = None
    expected_version: int | None = Field(default=None, ge=1)


class ModerationQueueItemResponse(BaseModel):
    """Summary row for admin approval queues and overviews."""

    id: uuid.UUID
    project_ref: str
    title: str
    category_id: uuid.UUID
    category_name: str
    client_name: str
    lifecycle_status: str
    status: str
    moderation_status: str
    submitted_at: datetime | None
    sla_hours_elapsed: int
    sla_breached: bool
    attachment_count: int
    all_attachments_clean: bool
    assigned_reviewer_id: uuid.UUID | None = None
    assigned_reviewer_name: str | None = None
    assigned_at: datetime | None = None
    version: int


class ModerationQueueListResponse(BaseModel):
    """Paginated moderation queue plus overview counters."""

    items: list[ModerationQueueItemResponse]
    total: int
    page: int
    page_size: int
    counts_by_status: dict[str, int]


class ModerationActionRecordResponse(BaseModel):
    """Persisted reviewer decision record."""

    id: uuid.UUID
    moderator_id: uuid.UUID
    moderator_name: str | None
    decision: str
    reason_code: str
    notes: str | None
    created_at: datetime


class AdminAuditEventResponse(BaseModel):
    """Audit event projection for the project history drawer."""

    id: uuid.UUID
    actor_user_id: uuid.UUID | None
    actor_role: str
    action: str
    reason: str | None
    before_state: dict[str, Any] | None
    after_state: dict[str, Any] | None
    created_at: datetime


class AdminProjectHistoryResponse(BaseModel):
    """Combined moderation decisions and immutable audit trail for a project."""

    project_id: uuid.UUID
    project_ref: str
    moderation_actions: list[ModerationActionRecordResponse]
    audit_events: list[AdminAuditEventResponse]


class AdminOverviewResponse(BaseModel):
    """Aggregated administrative dashboard summary respecting caller RBAC scope."""

    counts_by_status: dict[str, int]
    sla_breached_count: int
    pending_user_kyc_count: int
    total_audit_events_24h: int
    oldest_pending_projects: list[ModerationQueueItemResponse]


class AdminAuditLogItemResponse(BaseModel):
    """Authorized immutable audit log record returned by /admin/audit-logs."""

    id: uuid.UUID
    actor_user_id: uuid.UUID | None
    actor_role: str
    action: str
    entity_type: str
    entity_id: uuid.UUID | None
    request_id: str | None
    reason: str | None
    before_state: dict[str, Any] | None
    after_state: dict[str, Any] | None
    created_at: datetime


class AdminProjectResponse(ProjectResponse):
    """Full administrative project representation including internal financial budgets."""

    budget_type: str
    budget_min_minor: int
    budget_max_minor: int
    currency_code: str


class AdminAuditLogListResponse(BaseModel):
    """Paginated audit log list constrained to the caller's authorized scopes."""

    items: list[AdminAuditLogItemResponse]
    total: int
    page: int
    page_size: int
    allowed_scopes: list[str]
