"""Administrative project moderation endpoints enforced by `projects:moderate` RBAC."""

import uuid

from fastapi import APIRouter, Body, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.csrf import validate_origin_and_csrf
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_runtime_settings,
    require_any_permission,
    require_permission,
)
from app.schemas.moderation import (
    AdminApproveProjectRequest,
    AdminAssignReviewerRequest,
    AdminAuditLogListResponse,
    AdminOverviewResponse,
    AdminProjectHistoryResponse,
    AdminProjectResponse,
    AdminRejectProjectRequest,
    AdminRequestChangesRequest,
    ModerationQueueListResponse,
)
from app.services.moderation_service import ModerationService

router = APIRouter(prefix="/admin/projects", tags=["admin-moderation"])
governance_router = APIRouter(prefix="/admin", tags=["admin-governance"])
_moderation_service = ModerationService()


def _request_meta(request: Request) -> tuple[str | None, str]:
    req_id = getattr(request.state, "request_id", None)
    ip = request.client.host if request.client else "127.0.0.1"
    return req_id, ip


@router.get("/pending", response_model=ModerationQueueListResponse, status_code=status.HTTP_200_OK)
async def list_pending_projects(
    status_filter: str = Query(default="UNDER_REVIEW", alias="status"),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1, le=500),
    page_size: int = Query(default=20, ge=1, le=100),
    principal: AuthenticatedPrincipal = Depends(require_permission("projects:moderate")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ModerationQueueListResponse:
    """List pending moderation projects ordered by submission SLA."""
    return await _moderation_service.list_projects(
        db_session,
        admin_user=principal.user,
        status_filter=status_filter,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.get("/{project_id}", response_model=AdminProjectResponse, status_code=status.HTTP_200_OK)
async def get_project_for_review(
    project_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("projects:moderate")),
    db_session: AsyncSession = Depends(get_db_session),
) -> AdminProjectResponse:
    """Retrieve complete 8-step project payload and attachment statuses for moderation."""
    _req_id, ip = _request_meta(request)
    return await _moderation_service.get_project_for_review(
        db_session,
        project_id=project_id,
        admin_user=principal.user,
        ip_address=ip,
    )


@router.post(
    "/{project_id}/approve", response_model=AdminProjectResponse, status_code=status.HTTP_200_OK
)
async def approve_project(
    project_id: uuid.UUID,
    request: Request,
    payload: AdminApproveProjectRequest = Body(default_factory=AdminApproveProjectRequest),
    principal: AuthenticatedPrincipal = Depends(require_permission("projects:moderate")),
    db_session: AsyncSession = Depends(get_db_session),
) -> AdminProjectResponse:
    """Approve an UNDER_REVIEW project into PUBLISHED after verifying clean attachments."""
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _moderation_service.approve_project(
        db_session,
        project_id=project_id,
        admin_user=principal.user,
        admin_roles=principal.admin_roles,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/{project_id}/request-changes",
    response_model=AdminProjectResponse,
    status_code=status.HTTP_200_OK,
)
async def request_project_changes(
    project_id: uuid.UUID,
    payload: AdminRequestChangesRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("projects:moderate")),
    db_session: AsyncSession = Depends(get_db_session),
) -> AdminProjectResponse:
    """Return project to CHANGES_REQUESTED with mandatory reviewer notes."""
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _moderation_service.request_changes(
        db_session,
        project_id=project_id,
        admin_user=principal.user,
        admin_roles=principal.admin_roles,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/{project_id}/reject", response_model=AdminProjectResponse, status_code=status.HTTP_200_OK
)
async def reject_project(
    project_id: uuid.UUID,
    payload: AdminRejectProjectRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("projects:moderate")),
    db_session: AsyncSession = Depends(get_db_session),
) -> AdminProjectResponse:
    """Reject a project with mandatory reason and preserve moderation history."""
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _moderation_service.reject_project(
        db_session,
        project_id=project_id,
        admin_user=principal.user,
        admin_roles=principal.admin_roles,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/{project_id}/assign", response_model=AdminProjectResponse, status_code=status.HTTP_200_OK
)
async def assign_project_reviewer(
    project_id: uuid.UUID,
    request: Request,
    payload: AdminAssignReviewerRequest = Body(default_factory=AdminAssignReviewerRequest),
    principal: AuthenticatedPrincipal = Depends(require_permission("projects:moderate")),
    db_session: AsyncSession = Depends(get_db_session),
) -> AdminProjectResponse:
    """Assign an authorized administrator to moderate this project."""
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _moderation_service.assign_reviewer(
        db_session,
        project_id=project_id,
        admin_user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.get(
    "/{project_id}/history",
    response_model=AdminProjectHistoryResponse,
    status_code=status.HTTP_200_OK,
)
async def get_project_moderation_history(
    project_id: uuid.UUID,
    principal: AuthenticatedPrincipal = Depends(require_permission("projects:moderate")),
    db_session: AsyncSession = Depends(get_db_session),
) -> AdminProjectHistoryResponse:
    """Retrieve moderation decisions and audit history for a project."""
    return await _moderation_service.get_history(
        db_session,
        project_id=project_id,
        admin_user=principal.user,
    )


@governance_router.get(
    "/overview",
    response_model=AdminOverviewResponse,
    status_code=status.HTTP_200_OK,
)
async def get_admin_overview(
    principal: AuthenticatedPrincipal = Depends(
        require_any_permission(
            "projects:moderate",
            "platform:configure",
            "users:manage",
            "finance:manage",
            "support:manage",
        )
    ),
    db_session: AsyncSession = Depends(get_db_session),
) -> AdminOverviewResponse:
    """Retrieve administrative overview counts and oldest pending moderation items."""
    return await _moderation_service.get_overview(
        db_session,
        admin_user=principal.user,
        permissions=principal.permissions,
    )


@governance_router.get(
    "/audit-logs",
    response_model=AdminAuditLogListResponse,
    status_code=status.HTTP_200_OK,
)
async def list_admin_audit_logs(
    entity_type: str | None = Query(default=None, max_length=64),
    entity_id: uuid.UUID | None = Query(default=None),
    action: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1, le=500),
    page_size: int = Query(default=20, ge=1, le=100),
    principal: AuthenticatedPrincipal = Depends(
        require_any_permission(
            "audit:read_all",
            "audit:read_projects",
            "audit:read_users",
            "audit:read_finance",
            "audit:read_support",
        )
    ),
    db_session: AsyncSession = Depends(get_db_session),
) -> AdminAuditLogListResponse:
    """List immutable audit logs filtered strictly to the caller's authorized RBAC scopes."""
    return await _moderation_service.list_audit_logs(
        db_session,
        admin_user=principal.user,
        permissions=principal.permissions,
        entity_type=entity_type,
        entity_id=entity_id,
        action=action,
        page=page,
        page_size=page_size,
    )
