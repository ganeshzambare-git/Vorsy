"""Admin Homepage CMS & Public Homepage Announcement Config endpoints."""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.csrf import validate_origin_and_csrf
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_runtime_settings,
    require_permission,
)
from app.schemas.cms import (
    HomepageCmsAdminResponse,
    HomepageCmsPublicResponse,
    HomepageCmsRevisionResponse,
    HomepageCmsUpdateRequest,
    ServiceReviewCreateRequest,
    ServiceReviewResponse,
)
from app.services.cms_service import CmsService

router = APIRouter(prefix="/admin/cms", tags=["admin-cms"])
public_router = APIRouter(prefix="/public", tags=["public-cms"])
_cms_service = CmsService()


def _request_meta(request: Request) -> tuple[str | None, str]:
    req_id = getattr(request.state, "request_id", None)
    ip = request.client.host if request.client else "127.0.0.1"
    return req_id, ip


CmsSlug = Literal[
    "default",
    "privacy-policy",
    "terms-and-conditions",
    "working-guidelines",
    "about-team",
]


@public_router.get(
    "/homepage-config",
    response_model=HomepageCmsPublicResponse,
    status_code=status.HTTP_200_OK,
)
async def get_public_homepage_config(
    request: Request,
    slug: CmsSlug = Query(default="default"),
    db_session: AsyncSession = Depends(get_db_session),
) -> HomepageCmsPublicResponse:
    """Return published homepage/page CMS announcements synced with backend platform_fee_bps."""
    settings = get_runtime_settings(request)
    return await _cms_service.get_public_homepage_config(
        db_session, settings=settings, slug=slug
    )


@public_router.get(
    "/testimonials",
    response_model=list[ServiceReviewResponse],
    status_code=status.HTTP_200_OK,
)
async def list_public_service_reviews(
    db_session: AsyncSession = Depends(get_db_session),
) -> list[ServiceReviewResponse]:
    """Return published public service reviews for the landing page carousel."""
    return await _cms_service.list_public_reviews(db_session)


@public_router.post(
    "/testimonials",
    response_model=ServiceReviewResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_public_service_review(
    payload: ServiceReviewCreateRequest,
    db_session: AsyncSession = Depends(get_db_session),
) -> ServiceReviewResponse:
    """Submit a public service review that appears in the landing page carousel."""
    return await _cms_service.create_public_review(db_session, payload=payload)


@router.get(
    "/homepage",
    response_model=HomepageCmsAdminResponse,
    status_code=status.HTTP_200_OK,
)
async def get_admin_homepage_cms(
    request: Request,
    slug: CmsSlug = Query(default="default"),
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.cms.read")),
    db_session: AsyncSession = Depends(get_db_session),
) -> HomepageCmsAdminResponse:
    """Retrieve current CMS draft/published state."""
    settings = get_runtime_settings(request)
    return await _cms_service.get_admin_homepage(
        db_session, admin_user=principal.user, settings=settings, slug=slug
    )


@router.put(
    "/homepage",
    response_model=HomepageCmsAdminResponse,
    status_code=status.HTTP_200_OK,
)
async def save_homepage_cms_draft(
    payload: HomepageCmsUpdateRequest,
    request: Request,
    slug: CmsSlug = Query(default="default"),
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.cms.edit")),
    db_session: AsyncSession = Depends(get_db_session),
) -> HomepageCmsAdminResponse:
    """Save CMS draft and record revision."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _cms_service.save_draft(
        db_session,
        admin_user=principal.user,
        payload=payload,
        settings=settings,
        slug=slug,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/homepage/publish",
    response_model=HomepageCmsAdminResponse,
    status_code=status.HTTP_200_OK,
)
async def publish_homepage_cms(
    request: Request,
    slug: CmsSlug = Query(default="default"),
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.cms.publish")),
    db_session: AsyncSession = Depends(get_db_session),
) -> HomepageCmsAdminResponse:
    """Publish current CMS draft to the public site."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _cms_service.publish(
        db_session,
        admin_user=principal.user,
        settings=settings,
        slug=slug,
        request_id=req_id,
        ip_address=ip,
    )


@router.get(
    "/homepage/revisions",
    response_model=list[HomepageCmsRevisionResponse],
    status_code=status.HTTP_200_OK,
)
async def list_homepage_cms_revisions(
    slug: CmsSlug = Query(default="default"),
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.cms.read")),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[HomepageCmsRevisionResponse]:
    """List recent CMS revision snapshots."""
    return await _cms_service.list_revisions(db_session, admin_user=principal.user, slug=slug)


@router.post(
    "/homepage/rollback/{revision_id}",
    response_model=HomepageCmsAdminResponse,
    status_code=status.HTTP_200_OK,
)
async def rollback_homepage_cms(
    revision_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.cms.publish")),
    db_session: AsyncSession = Depends(get_db_session),
) -> HomepageCmsAdminResponse:
    """Rollback and publish a previous homepage CMS revision."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _cms_service.rollback(
        db_session,
        admin_user=principal.user,
        revision_id=revision_id,
        settings=settings,
        request_id=req_id,
        ip_address=ip,
    )
