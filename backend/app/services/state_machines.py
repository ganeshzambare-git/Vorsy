"""Authoritative 14-transition project lifecycle state machine and BR-001 material-edit engine."""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import ConflictError, ForbiddenError, ValidationError
from app.models.marketplace import Project
from app.services.audit_service import compute_jsonb_diff, record_audit_log


class ProjectLifecycleStatus(StrEnum):
    """Canonical project lifecycle states mapped onto projects.(status, moderation_status)."""

    DRAFT = "DRAFT"
    UNDER_REVIEW = "UNDER_REVIEW"
    CHANGES_REQUESTED = "CHANGES_REQUESTED"
    REJECTED = "REJECTED"
    PUBLISHED = "PUBLISHED"
    IN_PROGRESS = "IN_PROGRESS"
    CLOSED = "CLOSED"
    CANCELLED = "CANCELLED"
    EXPIRED = "EXPIRED"


MATERIAL_PROJECT_FIELDS: frozenset[str] = frozenset(
    {
        "title",
        "description",
        "scope_of_work",
        "objectives",
        "category_id",
        "subcategory_id",
        "service_mode",
        "country_code",
        "region_state",
        "city",
        "postal_code",
        "address_line",
        "budget_type",
        "budget_min_minor",
        "budget_max_minor",
        "currency_code",
        "required_skills",
        "draft_milestones",
    }
)


@dataclass(frozen=True)
class TransitionSpec:
    """Approved state-transition rule definition."""

    from_state: ProjectLifecycleStatus
    to_state: ProjectLifecycleStatus
    allowed_actors: frozenset[str]
    reason_required: bool
    audit_action: str


# Authoritative 14 approved project lifecycle transitions.
PROJECT_TRANSITION_MATRIX: dict[
    tuple[ProjectLifecycleStatus, ProjectLifecycleStatus], TransitionSpec
] = {
    (ProjectLifecycleStatus.DRAFT, ProjectLifecycleStatus.UNDER_REVIEW): TransitionSpec(
        from_state=ProjectLifecycleStatus.DRAFT,
        to_state=ProjectLifecycleStatus.UNDER_REVIEW,
        allowed_actors=frozenset({"client"}),
        reason_required=False,
        audit_action="project.submitted",
    ),
    (ProjectLifecycleStatus.DRAFT, ProjectLifecycleStatus.CANCELLED): TransitionSpec(
        from_state=ProjectLifecycleStatus.DRAFT,
        to_state=ProjectLifecycleStatus.CANCELLED,
        allowed_actors=frozenset({"client"}),
        reason_required=False,
        audit_action="project.cancelled",
    ),
    (ProjectLifecycleStatus.UNDER_REVIEW, ProjectLifecycleStatus.PUBLISHED): TransitionSpec(
        from_state=ProjectLifecycleStatus.UNDER_REVIEW,
        to_state=ProjectLifecycleStatus.PUBLISHED,
        allowed_actors=frozenset({"reviewer", "super_admin"}),
        reason_required=False,
        audit_action="project.approved",
    ),
    (
        ProjectLifecycleStatus.UNDER_REVIEW,
        ProjectLifecycleStatus.CHANGES_REQUESTED,
    ): TransitionSpec(
        from_state=ProjectLifecycleStatus.UNDER_REVIEW,
        to_state=ProjectLifecycleStatus.CHANGES_REQUESTED,
        allowed_actors=frozenset({"reviewer", "super_admin"}),
        reason_required=True,
        audit_action="project.changes_requested",
    ),
    (ProjectLifecycleStatus.UNDER_REVIEW, ProjectLifecycleStatus.REJECTED): TransitionSpec(
        from_state=ProjectLifecycleStatus.UNDER_REVIEW,
        to_state=ProjectLifecycleStatus.REJECTED,
        allowed_actors=frozenset({"reviewer", "super_admin"}),
        reason_required=True,
        audit_action="project.rejected",
    ),
    (ProjectLifecycleStatus.UNDER_REVIEW, ProjectLifecycleStatus.CANCELLED): TransitionSpec(
        from_state=ProjectLifecycleStatus.UNDER_REVIEW,
        to_state=ProjectLifecycleStatus.CANCELLED,
        allowed_actors=frozenset({"client"}),
        reason_required=False,
        audit_action="project.cancelled",
    ),
    (ProjectLifecycleStatus.CHANGES_REQUESTED, ProjectLifecycleStatus.UNDER_REVIEW): TransitionSpec(
        from_state=ProjectLifecycleStatus.CHANGES_REQUESTED,
        to_state=ProjectLifecycleStatus.UNDER_REVIEW,
        allowed_actors=frozenset({"client"}),
        reason_required=False,
        audit_action="project.resubmitted",
    ),
    (ProjectLifecycleStatus.CHANGES_REQUESTED, ProjectLifecycleStatus.CANCELLED): TransitionSpec(
        from_state=ProjectLifecycleStatus.CHANGES_REQUESTED,
        to_state=ProjectLifecycleStatus.CANCELLED,
        allowed_actors=frozenset({"client"}),
        reason_required=False,
        audit_action="project.cancelled",
    ),
    (ProjectLifecycleStatus.PUBLISHED, ProjectLifecycleStatus.UNDER_REVIEW): TransitionSpec(
        from_state=ProjectLifecycleStatus.PUBLISHED,
        to_state=ProjectLifecycleStatus.UNDER_REVIEW,
        allowed_actors=frozenset({"system"}),
        reason_required=True,
        audit_action="project.material_edit_reversion",
    ),
    (ProjectLifecycleStatus.PUBLISHED, ProjectLifecycleStatus.IN_PROGRESS): TransitionSpec(
        from_state=ProjectLifecycleStatus.PUBLISHED,
        to_state=ProjectLifecycleStatus.IN_PROGRESS,
        allowed_actors=frozenset({"client", "system"}),
        reason_required=False,
        audit_action="project.started",
    ),
    (ProjectLifecycleStatus.PUBLISHED, ProjectLifecycleStatus.CLOSED): TransitionSpec(
        from_state=ProjectLifecycleStatus.PUBLISHED,
        to_state=ProjectLifecycleStatus.CLOSED,
        allowed_actors=frozenset({"client", "system"}),
        reason_required=False,
        audit_action="project.closed",
    ),
    (ProjectLifecycleStatus.PUBLISHED, ProjectLifecycleStatus.EXPIRED): TransitionSpec(
        from_state=ProjectLifecycleStatus.PUBLISHED,
        to_state=ProjectLifecycleStatus.EXPIRED,
        allowed_actors=frozenset({"system"}),
        reason_required=False,
        audit_action="project.expired",
    ),
    (ProjectLifecycleStatus.PUBLISHED, ProjectLifecycleStatus.CANCELLED): TransitionSpec(
        from_state=ProjectLifecycleStatus.PUBLISHED,
        to_state=ProjectLifecycleStatus.CANCELLED,
        allowed_actors=frozenset({"client", "reviewer", "super_admin"}),
        reason_required=False,
        audit_action="project.cancelled",
    ),
    (ProjectLifecycleStatus.PUBLISHED, ProjectLifecycleStatus.REJECTED): TransitionSpec(
        from_state=ProjectLifecycleStatus.PUBLISHED,
        to_state=ProjectLifecycleStatus.REJECTED,
        allowed_actors=frozenset({"reviewer", "super_admin"}),
        reason_required=True,
        audit_action="project.rejected_post_publish",
    ),
}


def get_lifecycle_status(project: Project) -> ProjectLifecycleStatus:
    """Resolve canonical lifecycle state from persisted status + moderation_status columns."""
    if project.status == "draft" and project.moderation_status == "changes_requested":
        return ProjectLifecycleStatus.CHANGES_REQUESTED
    if project.status == "draft":
        return ProjectLifecycleStatus.DRAFT
    if project.status == "pending_review":
        return ProjectLifecycleStatus.UNDER_REVIEW
    if project.status == "open":
        return ProjectLifecycleStatus.PUBLISHED
    if project.status == "in_progress":
        return ProjectLifecycleStatus.IN_PROGRESS
    if project.status == "completed":
        return ProjectLifecycleStatus.CLOSED
    if project.status == "cancelled":
        return ProjectLifecycleStatus.CANCELLED
    if project.status == "expired":
        return ProjectLifecycleStatus.EXPIRED
    if project.status == "rejected":
        return ProjectLifecycleStatus.REJECTED
    raise ConflictError(
        f"Unsupported persisted project state: {project.status}/{project.moderation_status}.",
        code="INVALID_PROJECT_STATE",
    )


def _apply_db_state(project: Project, target: ProjectLifecycleStatus, now: datetime) -> None:
    if target == ProjectLifecycleStatus.DRAFT:
        project.status = "draft"
        project.moderation_status = "pending"
    elif target == ProjectLifecycleStatus.UNDER_REVIEW:
        project.status = "pending_review"
        project.moderation_status = "pending"
        project.submitted_at = now
    elif target == ProjectLifecycleStatus.CHANGES_REQUESTED:
        project.status = "draft"
        project.moderation_status = "changes_requested"
    elif target == ProjectLifecycleStatus.PUBLISHED:
        project.status = "open"
        project.moderation_status = "approved"
        project.published_at = now
    elif target == ProjectLifecycleStatus.IN_PROGRESS:
        project.status = "in_progress"
    elif target == ProjectLifecycleStatus.CLOSED:
        project.status = "completed"
    elif target == ProjectLifecycleStatus.CANCELLED:
        project.status = "cancelled"
    elif target == ProjectLifecycleStatus.EXPIRED:
        project.status = "expired"
    elif target == ProjectLifecycleStatus.REJECTED:
        project.status = "rejected"
        project.moderation_status = "rejected"


def snapshot_project_fields(project: Project) -> dict[str, Any]:
    """Extract normalized snapshot of project attributes for BR-001 diff detection."""
    return {
        field: getattr(project, field)
        for field in (
            *MATERIAL_PROJECT_FIELDS,
            "estimated_start_date",
            "expected_completion_date",
            "application_deadline_at",
            "experience_level",
            "qualifications",
            "additional_requirements",
            "location_confirmed",
            "privacy_acknowledged",
            "terms_acknowledged",
        )
    }


def detect_material_changes(
    before_snapshot: dict[str, Any],
    after_snapshot: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any], list[str]]:
    """Compare before/after snapshots against BR-001 material field definitions."""
    return compute_jsonb_diff(before_snapshot, after_snapshot, MATERIAL_PROJECT_FIELDS)


async def transition_project_state(
    session: AsyncSession,
    *,
    project: Project,
    target_state: ProjectLifecycleStatus,
    actor_type: str,
    actor_user_id: uuid.UUID | None,
    actor_role: str,
    reason: str | None = None,
    expected_version: int | None = None,
    request_id: str | None = None,
    ip_address: str | None = None,
    extra_before: dict[str, Any] | None = None,
    extra_after: dict[str, Any] | None = None,
    changed_fields: list[str] | None = None,
) -> ProjectLifecycleStatus:
    """Validate and execute a transaction-safe project lifecycle transition with audit trail."""
    current_state = get_lifecycle_status(project)
    if expected_version is not None and project.version != expected_version:
        raise ConflictError(
            "This project was updated concurrently. Refresh and try again.",
            code="VERSION_CONFLICT",
        )

    spec = PROJECT_TRANSITION_MATRIX.get((current_state, target_state))
    if spec is None:
        raise ConflictError(
            f"Cannot transition project from {current_state.value} to {target_state.value}.",
            code="INVALID_STATE_TRANSITION",
        )

    if actor_type not in spec.allowed_actors:
        raise ForbiddenError(
            f"Actor '{actor_type}' cannot perform transition "
            f"{current_state.value} -> {target_state.value}.",
            code="TRANSITION_ACTOR_FORBIDDEN",
        )

    cleaned_reason = reason.strip() if reason else None
    if spec.reason_required and not cleaned_reason:
        raise ValidationError(
            "A clear reason is required for this project status change.",
            code="REASON_REQUIRED",
        )

    now = datetime.now(UTC)
    before_payload = {"lifecycle_status": current_state.value, "version": project.version}
    if extra_before:
        before_payload.update(extra_before)

    _apply_db_state(project, target_state, now)
    project.version += 1

    after_payload = {
        "lifecycle_status": target_state.value,
        "db_status": project.status,
        "moderation_status": project.moderation_status,
        "version": project.version,
    }
    if extra_after:
        after_payload.update(extra_after)

    await record_audit_log(
        session,
        actor_user_id=actor_user_id,
        actor_role=actor_role,
        action=spec.audit_action,
        entity_type="project",
        entity_id=project.id,
        request_id=request_id,
        ip_address=ip_address,
        before_state=before_payload,
        after_state=after_payload,
        changed_fields=changed_fields,
        reason=cleaned_reason,
    )
    return target_state
