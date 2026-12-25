"""Client profile and contact privacy endpoints."""

from fastapi import APIRouter, Depends, Request, status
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
    ClientPrivacyUpdateRequest,
    ClientProfileResponse,
    ClientProfileWriteRequest,
)
from app.services.profile_service import ProfileService

router = APIRouter(prefix="/clients", tags=["clients"])
_profile_service = ProfileService()


def _require_client_or_admin(principal: AuthenticatedPrincipal) -> None:
    """Strictly restrict client personal workspace endpoints to Customer / Client accounts."""
    if principal.user.account_type != "client":
        raise ForbiddenError("Client account privileges required.", code="CLIENT_ROLE_REQUIRED")


def _request_meta(request: Request) -> tuple[str | None, str]:
    req_id = getattr(request.state, "request_id", None)
    ip = request.client.host if request.client else "127.0.0.1"
    return req_id, ip


@router.get("/profile", response_model=ClientProfileResponse, status_code=status.HTTP_200_OK)
async def get_client_profile(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ClientProfileResponse:
    """Retrieve the authenticated client's profile."""
    _require_client_or_admin(principal)
    return await _profile_service.get_client_profile(db_session, user=principal.user)


@router.post("/profile", response_model=ClientProfileResponse, status_code=status.HTTP_201_CREATED)
async def create_client_profile(
    payload: ClientProfileWriteRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ClientProfileResponse:
    """Create the authenticated client's profile."""
    _require_client_or_admin(principal)
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _profile_service.create_client_profile(
        db_session,
        user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.put("/profile", response_model=ClientProfileResponse, status_code=status.HTTP_200_OK)
async def update_client_profile(
    payload: ClientProfileWriteRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ClientProfileResponse:
    """Create or update the authenticated client's profile."""
    _require_client_or_admin(principal)
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _profile_service.update_client_profile(
        db_session,
        user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.patch(
    "/profile/privacy",
    response_model=ClientProfileResponse,
    status_code=status.HTTP_200_OK,
)
async def update_client_privacy(
    payload: ClientPrivacyUpdateRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ClientProfileResponse:
    """Update client contact-sharing preferences (phone & address on application)."""
    _require_client_or_admin(principal)
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _profile_service.update_client_privacy(
        db_session,
        user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )
