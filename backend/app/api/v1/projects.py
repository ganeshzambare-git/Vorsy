"""Project draft, 8-step wizard, submission, and status endpoints."""

import uuid
from typing import Any

from fastapi import APIRouter, Body, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.csrf import validate_origin_and_csrf
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_current_principal,
    get_optional_principal,
    get_runtime_settings,
)
from app.exceptions import ForbiddenError
from app.schemas.discovery import ProjectPublicDetailOut, ProjectPublicListResponse
from app.schemas.projects import (
    ProjectCreateDraftRequest,
    ProjectFullUpdateRequest,
    ProjectListResponse,
    ProjectResponse,
    ProjectStatusResponse,
    ProjectSubmitRequest,
)
from app.services.project_discovery_svc import ProjectDiscoveryService
from app.services.project_service import ProjectService

router = APIRouter(prefix="/projects", tags=["projects"])
_project_service = ProjectService()
_discovery_service = ProjectDiscoveryService()


def _require_client_or_admin(principal: AuthenticatedPrincipal) -> None:
    """Strictly restrict client project authoring routes to Customer / Client accounts."""
    if principal.user.account_type != "client":
        raise ForbiddenError("Client account privileges required.", code="CLIENT_ROLE_REQUIRED")


def _request_meta(request: Request) -> tuple[str | None, str]:
    req_id = getattr(request.state, "request_id", None)
    ip = request.client.host if request.client else "127.0.0.1"
    return req_id, ip


@router.get("", response_model=ProjectPublicListResponse, status_code=status.HTTP_200_OK)
async def list_public_projects(
    keyword: str | None = Query(default=None, max_length=120),
    category_id: uuid.UUID | None = Query(default=None),
    city: str | None = Query(default=None, max_length=100),
    pin_code: str | None = Query(default=None, max_length=20),
    min_budget: int | None = Query(default=None),
    max_budget: int | None = Query(default=None),
    experience_level: str | None = Query(default=None, max_length=32),
    staffing_status: str | None = Query(default=None, max_length=32),
    sort_by: str = Query(default="published_at_desc", max_length=32),
    page: int = Query(default=1),
    page_size: int = Query(default=20),
    principal: AuthenticatedPrincipal | None = Depends(get_optional_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProjectPublicListResponse:
    """Discover moderated open projects enforcing specialization and Admin-only financial rules."""
    return await _discovery_service.search_projects(
        db_session,
        keyword=keyword,
        category_id=category_id,
        city=city,
        pin_code=pin_code,
        min_budget=min_budget,
        max_budget=max_budget,
        experience_level=experience_level,
        staffing_status=staffing_status,
        sort_by=sort_by,
        page=page,
        page_size=page_size,
        viewer_principal=principal,
    )


@router.get(
    "/public/{id_or_ref}",
    response_model=ProjectPublicDetailOut,
    status_code=status.HTTP_200_OK,
)
async def get_public_project_detail(
    id_or_ref: str,
    principal: AuthenticatedPrincipal | None = Depends(get_optional_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProjectPublicDetailOut:
    """Public project detail endpoint by UUID or VRK reference for Screen 08."""
    return await _discovery_service.get_public_project_detail(
        db_session, id_or_ref=id_or_ref, viewer_principal=principal
    )


@router.get("/my", response_model=ProjectListResponse, status_code=status.HTTP_200_OK)
async def list_my_projects(
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1, le=500),
    page_size: int = Query(default=20, ge=1, le=100),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProjectListResponse:
    """List the authenticated client's projects and dashboard counts."""
    _require_client_or_admin(principal)
    return await _project_service.list_my_projects(
        db_session,
        user=principal.user,
        status_filter=status_filter,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
async def create_project_draft(
    payload: ProjectCreateDraftRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProjectResponse:
    """Create a new project draft with unique VRK-YYYY-NNNNN reference."""
    _require_client_or_admin(principal)
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _project_service.create_draft(
        db_session,
        user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.get("/{project_id}", response_model=ProjectResponse, status_code=status.HTTP_200_OK)
async def get_project(
    project_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProjectResponse:
    """Retrieve a project respecting ownership, publication status, and contact privacy."""
    _req_id, ip = _request_meta(request)
    return await _project_service.get_project(
        db_session,
        project_id=project_id,
        viewer_user=principal.user,
        ip_address=ip,
    )


@router.put("/{project_id}", response_model=ProjectResponse, status_code=status.HTTP_200_OK)
async def update_project(
    project_id: uuid.UUID,
    payload: ProjectFullUpdateRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProjectResponse:
    """Update project fields; enforces BR-001 re-review on material published edits."""
    _require_client_or_admin(principal)
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _project_service.update_project(
        db_session,
        project_id=project_id,
        user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.patch(
    "/{project_id}/steps/{step}",
    response_model=ProjectResponse,
    status_code=status.HTTP_200_OK,
)
async def update_project_step(
    project_id: uuid.UUID,
    step: int,
    request: Request,
    payload: dict[str, Any] = Body(...),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProjectResponse:
    """Save a single project wizard step (1-8)."""
    _require_client_or_admin(principal)
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _project_service.update_step(
        db_session,
        project_id=project_id,
        step=step,
        raw_payload=payload,
        user=principal.user,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/{project_id}/submit",
    response_model=ProjectResponse,
    status_code=status.HTTP_200_OK,
)
async def submit_project(
    project_id: uuid.UUID,
    request: Request,
    payload: ProjectSubmitRequest = Body(default_factory=ProjectSubmitRequest),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProjectResponse:
    """Validate mandatory steps and clean attachments, transitioning project to UNDER_REVIEW."""
    _require_client_or_admin(principal)
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _project_service.submit_project(
        db_session,
        project_id=project_id,
        user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.get(
    "/{project_id}/status",
    response_model=ProjectStatusResponse,
    status_code=status.HTTP_200_OK,
)
async def get_project_status(
    project_id: uuid.UUID,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProjectStatusResponse:
    """Retrieve project lifecycle status and step progress."""
    return await _project_service.get_project_status(
        db_session,
        project_id=project_id,
        user=principal.user,
    )
