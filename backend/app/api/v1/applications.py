"""Application submission, immediate contact reveal (BR-004), and multi-worker hiring APIs."""

import uuid

from fastapi import APIRouter, Body, Depends, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.csrf import validate_origin_and_csrf
from app.core.rate_limit import RateLimiter
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_current_principal,
    get_rate_limiter,
    get_runtime_settings,
)
from app.schemas.application import (
    AcceptApplicationRequest,
    ApplicationCreateRequest,
    ApplicationDecisionResponse,
    ApplicationResponse,
    ClientProjectApplicantsResponse,
    ContactRevealResponse,
    RejectApplicationRequest,
)
from app.services.application_svc import ApplicationService
from app.services.contact_reveal_svc import ContactRevealService

router = APIRouter(tags=["applications"])
_application_service = ApplicationService()
_contact_reveal_service = ContactRevealService()


def _request_meta(request: Request) -> tuple[str | None, str]:
    req_id = getattr(request.state, "request_id", None)
    ip = request.client.host if request.client else "127.0.0.1"
    return req_id, ip


@router.post(
    "/freelancers/projects/{project_id}/apply",
    response_model=ApplicationResponse,
    status_code=status.HTTP_201_CREATED,
)
async def apply_to_project(
    project_id: uuid.UUID,
    payload: ApplicationCreateRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    rate_limiter: RateLimiter = Depends(get_rate_limiter),
    db_session: AsyncSession = Depends(get_db_session),
) -> ApplicationResponse:
    """Submit a single freelancer application to an eligible public project."""
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _application_service.apply_to_project(
        db_session,
        project_id=project_id,
        freelancer_user=principal.user,
        payload=payload,
        rate_limiter=rate_limiter,
        request_id=req_id,
        ip_address=ip,
    )


@router.get(
    "/freelancers/applications",
    response_model=list[ApplicationResponse],
    status_code=status.HTTP_200_OK,
)
async def list_my_applications(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[ApplicationResponse]:
    """List applications submitted by the authenticated freelancer."""
    return await _application_service.list_my_applications(
        db_session, freelancer_user=principal.user
    )


@router.get(
    "/freelancers/applications/{application_id}/contact",
    response_model=ContactRevealResponse,
    status_code=status.HTTP_200_OK,
)
async def reveal_application_contact(
    application_id: uuid.UUID,
    request: Request,
    response: Response,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    rate_limiter: RateLimiter = Depends(get_rate_limiter),
    db_session: AsyncSession = Depends(get_db_session),
) -> ContactRevealResponse:
    """Immediate permission-controlled client contact reveal with immutable logging (BR-004)."""
    _req_id, ip = _request_meta(request)
    result = await _contact_reveal_service.reveal_client_contact(
        db_session,
        application_id=application_id,
        freelancer_user=principal.user,
        rate_limiter=rate_limiter,
        ip_address=ip,
        user_agent=request.headers.get("user-agent"),
    )
    response.headers["Cache-Control"] = "no-store, private"
    response.headers["Pragma"] = "no-cache"
    return result


@router.get(
    "/clients/projects/{project_id}/applications",
    response_model=ClientProjectApplicantsResponse,
    status_code=status.HTTP_200_OK,
)
async def list_client_project_applicants(
    project_id: uuid.UUID,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ClientProjectApplicantsResponse:
    """Retrieve applicant list and worker capacity stats for client hiring (Screen 09)."""
    return await _application_service.list_project_applicants(
        db_session, project_id=project_id, client_user=principal.user
    )


@router.post(
    "/clients/applications/{application_id}/shortlist",
    response_model=ApplicationDecisionResponse,
    status_code=status.HTTP_200_OK,
)
async def shortlist_applicant(
    application_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ApplicationDecisionResponse:
    """Shortlist an eligible submitted application."""
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _application_service.shortlist_application(
        db_session,
        application_id=application_id,
        client_user=principal.user,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/clients/applications/{application_id}/accept",
    response_model=ApplicationDecisionResponse,
    status_code=status.HTTP_200_OK,
)
async def accept_applicant(
    application_id: uuid.UUID,
    request: Request,
    payload: AcceptApplicationRequest = Body(default_factory=AcceptApplicationRequest),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ApplicationDecisionResponse:
    """Accept applicant, enforce worker capacity, create assignment + immutable contract."""
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _application_service.accept_application(
        db_session,
        application_id=application_id,
        client_user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/clients/applications/{application_id}/reject",
    response_model=ApplicationDecisionResponse,
    status_code=status.HTTP_200_OK,
)
async def reject_applicant(
    application_id: uuid.UUID,
    request: Request,
    payload: RejectApplicationRequest = Body(default_factory=RejectApplicationRequest),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ApplicationDecisionResponse:
    """Reject a submitted or shortlisted application."""
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _application_service.reject_application(
        db_session,
        application_id=application_id,
        client_user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )
