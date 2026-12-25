"""Administrative RBAC-protected governance and capability endpoints."""

import uuid

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.csrf import validate_origin_and_csrf
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_runtime_settings,
    require_any_permission,
    require_permission,
)
from app.schemas.auth import (
    AdminUpdateSpecializationRequest,
    AssignAdminRoleRequest,
    AuthMessageResponse,
)
from app.services.auth_service import AuthService

router = APIRouter(prefix="/admin/rbac", tags=["admin-rbac"])
_auth_service = AuthService()


@router.post(
    "/roles/assign",
    response_model=AuthMessageResponse,
    status_code=status.HTTP_200_OK,
)
async def assign_admin_role(
    payload: AssignAdminRoleRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(
        require_permission("platform:configure", require_step_up=True)
    ),
    db_session: AsyncSession = Depends(get_db_session),
) -> AuthMessageResponse:
    """Assign one of the five approved admin roles (Super Admin + 5m step-up required)."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    await _auth_service.assign_admin_role(
        db_session,
        actor_user=principal.user,
        target_user_id=payload.user_id,
        role_code=payload.role_code,
        client_ip=request.client.host if request.client else "127.0.0.1",
    )
    return AuthMessageResponse(message=f"Role '{payload.role_code}' assigned successfully.")


@router.post(
    "/workers/{user_id}/specialization",
    response_model=AuthMessageResponse,
    status_code=status.HTTP_200_OK,
)
async def update_worker_specialization(
    user_id: uuid.UUID,
    payload: AdminUpdateSpecializationRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(
        require_permission("users:manage", require_step_up=True)
    ),
    db_session: AsyncSession = Depends(get_db_session),
) -> AuthMessageResponse:
    """Admin-only endpoint to update a worker's locked specialization with audit logging."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    await _auth_service.update_worker_specialization(
        db_session,
        actor_user=principal.user,
        target_user_id=user_id,
        worker_specialization=payload.worker_specialization,
        reason=payload.reason,
        client_ip=request.client.host if request.client else "127.0.0.1",
    )
    return AuthMessageResponse(
        message=f"Worker specialization updated to '{payload.worker_specialization}'."
    )


@router.get("/projects/access", response_model=AuthMessageResponse)
async def check_project_moderation_access(
    _principal: AuthenticatedPrincipal = Depends(require_permission("projects:moderate")),
) -> AuthMessageResponse:
    """Verify Project Reviewer / Super Admin access."""
    return AuthMessageResponse(message="Project moderation access granted.")


@router.get("/users/access", response_model=AuthMessageResponse)
async def check_user_management_access(
    _principal: AuthenticatedPrincipal = Depends(require_permission("users:manage")),
) -> AuthMessageResponse:
    """Verify User Manager / Super Admin access."""
    return AuthMessageResponse(message="User management access granted.")


@router.get("/finance/access", response_model=AuthMessageResponse)
async def check_finance_access(
    _principal: AuthenticatedPrincipal = Depends(require_permission("finance:manage")),
) -> AuthMessageResponse:
    """Verify Finance Manager / Super Admin access."""
    return AuthMessageResponse(message="Finance operations access granted.")


@router.get("/support/access", response_model=AuthMessageResponse)
async def check_support_access(
    _principal: AuthenticatedPrincipal = Depends(require_permission("support:manage")),
) -> AuthMessageResponse:
    """Verify Support Manager / Super Admin access."""
    return AuthMessageResponse(message="Support operations access granted.")


@router.get("/audit/access", response_model=dict[str, list[str]])
async def check_audit_access(
    principal: AuthenticatedPrincipal = Depends(
        require_any_permission(
            "audit:read_all",
            "audit:read_projects",
            "audit:read_users",
            "audit:read_finance",
            "audit:read_support",
        )
    ),
) -> dict[str, list[str]]:
    """Return scoped audit permissions granted to the authenticated administrator."""
    audit_perms = sorted(p for p in principal.permissions if p.startswith("audit:"))
    return {"audit_scopes": audit_perms}
