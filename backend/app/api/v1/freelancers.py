"""Freelancer profile, skills, and portfolio endpoints."""

import uuid

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.csrf import validate_origin_and_csrf
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_current_principal,
    get_runtime_settings,
)
from app.exceptions import ForbiddenError
from app.schemas.profiles import (
    FreelancerProfileResponse,
    FreelancerProfileWriteRequest,
    FreelancerSkillResponse,
    FreelancerSkillsUpdateRequest,
    PortfolioItemResponse,
    PortfolioItemWriteRequest,
)
from app.services.profile_service import ProfileService

router = APIRouter(prefix="/freelancers", tags=["freelancers"])
_profile_service = ProfileService()


def _require_freelancer_or_admin(principal: AuthenticatedPrincipal) -> None:
    """Strictly restrict freelancer workspace endpoints to Worker / Freelancer accounts."""
    if principal.user.account_type != "freelancer":
        raise ForbiddenError(
            "Freelancer account privileges required.",
            code="FREELANCER_ROLE_REQUIRED",
        )


def _request_meta(request: Request) -> tuple[str | None, str]:
    req_id = getattr(request.state, "request_id", None)
    ip = request.client.host if request.client else "127.0.0.1"
    return req_id, ip


@router.get("/profile", response_model=FreelancerProfileResponse, status_code=status.HTTP_200_OK)
async def get_freelancer_profile(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> FreelancerProfileResponse:
    """Retrieve the authenticated freelancer's profile."""
    _require_freelancer_or_admin(principal)
    return await _profile_service.get_freelancer_profile(db_session, user=principal.user)


@router.post(
    "/profile",
    response_model=FreelancerProfileResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_freelancer_profile(
    payload: FreelancerProfileWriteRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> FreelancerProfileResponse:
    """Create the authenticated freelancer's profile."""
    _require_freelancer_or_admin(principal)
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _profile_service.create_freelancer_profile(
        db_session,
        user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.put("/profile", response_model=FreelancerProfileResponse, status_code=status.HTTP_200_OK)
async def update_freelancer_profile(
    payload: FreelancerProfileWriteRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> FreelancerProfileResponse:
    """Create or update the authenticated freelancer's profile."""
    _require_freelancer_or_admin(principal)
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _profile_service.update_freelancer_profile(
        db_session,
        user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.get(
    "/skills",
    response_model=list[FreelancerSkillResponse],
    status_code=status.HTTP_200_OK,
)
async def get_freelancer_skills(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[FreelancerSkillResponse]:
    """Retrieve the authenticated freelancer's skills."""
    _require_freelancer_or_admin(principal)
    return await _profile_service.get_freelancer_skills(db_session, user=principal.user)


@router.put(
    "/skills",
    response_model=list[FreelancerSkillResponse],
    status_code=status.HTTP_200_OK,
)
async def replace_freelancer_skills(
    payload: FreelancerSkillsUpdateRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[FreelancerSkillResponse]:
    """Replace the authenticated freelancer's skill set."""
    _require_freelancer_or_admin(principal)
    validate_origin_and_csrf(request, get_runtime_settings(request))
    return await _profile_service.replace_freelancer_skills(
        db_session,
        user=principal.user,
        payload=payload,
    )


@router.get(
    "/portfolio",
    response_model=list[PortfolioItemResponse],
    status_code=status.HTTP_200_OK,
)
async def list_portfolio(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[PortfolioItemResponse]:
    """Retrieve the authenticated freelancer's portfolio items."""
    _require_freelancer_or_admin(principal)
    return await _profile_service.list_portfolio(db_session, user=principal.user)


@router.post(
    "/portfolio",
    response_model=PortfolioItemResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_portfolio_item(
    payload: PortfolioItemWriteRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> PortfolioItemResponse:
    """Add a new portfolio item with URL scheme and attachment ownership checks."""
    _require_freelancer_or_admin(principal)
    validate_origin_and_csrf(request, get_runtime_settings(request))
    return await _profile_service.create_portfolio_item(
        db_session,
        user=principal.user,
        payload=payload,
    )


@router.put(
    "/portfolio/{item_id}",
    response_model=PortfolioItemResponse,
    status_code=status.HTTP_200_OK,
)
async def update_portfolio_item(
    item_id: uuid.UUID,
    payload: PortfolioItemWriteRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> PortfolioItemResponse:
    """Update an owned freelancer portfolio item."""
    _require_freelancer_or_admin(principal)
    validate_origin_and_csrf(request, get_runtime_settings(request))
    return await _profile_service.update_portfolio_item(
        db_session,
        user=principal.user,
        item_id=item_id,
        payload=payload,
    )


@router.delete("/portfolio/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_portfolio_item(
    item_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> Response:
    """Delete an owned freelancer portfolio item."""
    _require_freelancer_or_admin(principal)
    validate_origin_and_csrf(request, get_runtime_settings(request))
    await _profile_service.delete_portfolio_item(
        db_session,
        user=principal.user,
        item_id=item_id,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
