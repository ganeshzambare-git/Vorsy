"""Milestone delivery, approval, rework, and assignment execution endpoints."""

import uuid

from fastapi import APIRouter, Body, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.csrf import validate_origin_and_csrf
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_current_principal,
    get_runtime_settings,
)
from app.schemas.execution import (
    ContractExecutionDetailOut,
    MilestoneApproveRequest,
    MilestoneOut,
    MilestoneReworkRequest,
    MilestoneSubmitRequest,
)
from app.services.execution_svc import ExecutionService

router = APIRouter(tags=["execution"])
_execution_service = ExecutionService()


def _request_meta(request: Request) -> tuple[str | None, str]:
    req_id = getattr(request.state, "request_id", None)
    ip = request.client.host if request.client else "127.0.0.1"
    return req_id, ip


@router.post(
    "/milestones/{milestone_id}/submit",
    response_model=MilestoneOut,
    status_code=status.HTTP_200_OK,
)
async def submit_milestone(
    milestone_id: uuid.UUID,
    payload: MilestoneSubmitRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> MilestoneOut:
    """Freelancer submits milestone deliverables with clean malware-scanned evidence."""
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _execution_service.submit_milestone(
        db_session,
        milestone_id=milestone_id,
        freelancer_user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/milestones/{milestone_id}/approve",
    response_model=MilestoneOut,
    status_code=status.HTTP_200_OK,
)
async def approve_milestone(
    milestone_id: uuid.UUID,
    request: Request,
    payload: MilestoneApproveRequest = Body(default_factory=MilestoneApproveRequest),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> MilestoneOut:
    """Client approves a submitted milestone."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _execution_service.approve_milestone(
        db_session,
        milestone_id=milestone_id,
        client_user=principal.user,
        payload=payload,
        settings=settings,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/milestones/{milestone_id}/request-changes",
    response_model=MilestoneOut,
    status_code=status.HTTP_200_OK,
)
async def request_milestone_rework(
    milestone_id: uuid.UUID,
    payload: MilestoneReworkRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> MilestoneOut:
    """Client requests milestone rework with a mandatory reason while preserving history."""
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _execution_service.request_milestone_rework(
        db_session,
        milestone_id=milestone_id,
        client_user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.get(
    "/clients/projects/{project_id}/execution",
    response_model=list[ContractExecutionDetailOut],
    status_code=status.HTTP_200_OK,
)
async def get_client_project_execution(
    project_id: uuid.UUID,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[ContractExecutionDetailOut]:
    """Retrieve active assignments, immutable contracts, and milestones for Screen 10."""
    return await _execution_service.get_client_project_execution(
        db_session, project_id=project_id, client_user=principal.user
    )


@router.get(
    "/freelancers/assignments",
    response_model=list[ContractExecutionDetailOut],
    status_code=status.HTTP_200_OK,
)
async def list_freelancer_assignments(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[ContractExecutionDetailOut]:
    """List assignments and milestones for the authenticated freelancer."""
    return await _execution_service.list_freelancer_assignments(
        db_session, freelancer_user=principal.user
    )


@router.get(
    "/freelancers/assignments/{assignment_id}",
    response_model=ContractExecutionDetailOut,
    status_code=status.HTTP_200_OK,
)
async def get_freelancer_assignment(
    assignment_id: uuid.UUID,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ContractExecutionDetailOut:
    """Retrieve detailed contract and milestone state for one freelancer assignment."""
    return await _execution_service.get_freelancer_assignment(
        db_session, assignment_id=assignment_id, freelancer_user=principal.user
    )
