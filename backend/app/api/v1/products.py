"""Admin Product Management & Public Featured Product Showcase endpoints."""

import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Query, Request, Response, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.csrf import validate_origin_and_csrf
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_optional_principal,
    get_runtime_settings,
    require_permission,
)
from app.schemas.products import (
    ProductCategoryCreate,
    ProductCategoryResponse,
    ProductCreate,
    ProductDashboardStatsResponse,
    ProductImageCreate,
    ProductImageResponse,
    ProductListResponse,
    ProductPublicResponse,
    ProductResponse,
    ProductUpdate,
)
from app.services.product_service import ProductService
from app.services.storage_service import ObjectStorageBackend, S3ObjectStorageBackend

router = APIRouter(prefix="/admin/products", tags=["admin-products"])
public_router = APIRouter(prefix="/products", tags=["public-products"])
_product_service = ProductService()


def _get_storage(request: Request, settings: Settings) -> ObjectStorageBackend:
    override = getattr(request.app.state, "storage_backend", None)
    if override is not None:
        return override  # type: ignore[no-any-return]
    return S3ObjectStorageBackend(settings)


def _request_meta(request: Request) -> tuple[str | None, str]:
    req_id = getattr(request.state, "request_id", None)
    ip = request.client.host if request.client else "127.0.0.1"
    return req_id, ip


# --- Admin Product Categories & Dashboard ---


@router.get(
    "/categories",
    response_model=list[ProductCategoryResponse],
    status_code=status.HTTP_200_OK,
)
async def list_product_categories(
    _principal: AuthenticatedPrincipal = Depends(require_permission("admin.products.read")),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[ProductCategoryResponse]:
    """List active product categories."""
    return await _product_service.list_categories(db_session)


@router.post(
    "/categories",
    response_model=ProductCategoryResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_product_category(
    payload: ProductCategoryCreate,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.products.create")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProductCategoryResponse:
    """Create a product category."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _product_service.create_category(
        db_session,
        admin_user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.get(
    "/stats",
    response_model=ProductDashboardStatsResponse,
    status_code=status.HTTP_200_OK,
)
async def get_product_dashboard_stats(
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.products.read")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProductDashboardStatsResponse:
    """Return live backend product inventory & watermark error statistics."""
    return await _product_service.get_dashboard_stats(db_session, admin_user=principal.user)


# --- Admin Product CRUD & Publishing ---


@router.get(
    "",
    response_model=ProductListResponse,
    status_code=status.HTTP_200_OK,
)
async def list_admin_products(
    search: str | None = None,
    category_id: uuid.UUID | None = None,
    status_filter: str | None = None,
    featured_filter: bool | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    sort_by: str = "updated_desc",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.products.read")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProductListResponse:
    """List admin products with search, filters, sorting, and pagination."""
    return await _product_service.list_admin_products(
        db_session,
        admin_user=principal.user,
        search=search,
        category_id=category_id,
        status_filter=status_filter,
        featured_filter=featured_filter,
        date_from=date_from,
        date_to=date_to,
        sort_by=sort_by,
        page=page,
        page_size=page_size,
    )


@router.post(
    "",
    response_model=ProductResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_admin_product(
    payload: ProductCreate,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.products.create")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProductResponse:
    """Create a new product listing (draft by default)."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _product_service.create_product(
        db_session,
        admin_user=principal.user,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.get(
    "/{product_id}",
    response_model=ProductResponse,
    status_code=status.HTTP_200_OK,
)
async def get_admin_product(
    product_id: uuid.UUID,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.products.read")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProductResponse:
    """Retrieve full admin product details."""
    return await _product_service.get_admin_product(
        db_session, admin_user=principal.user, product_id=product_id
    )


@router.patch(
    "/{product_id}",
    response_model=ProductResponse,
    status_code=status.HTTP_200_OK,
)
async def update_admin_product(
    product_id: uuid.UUID,
    payload: ProductUpdate,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.products.update")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProductResponse:
    """Update product fields."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _product_service.update_product(
        db_session,
        admin_user=principal.user,
        product_id=product_id,
        payload=payload,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/{product_id}/publish",
    response_model=ProductResponse,
    status_code=status.HTTP_200_OK,
)
async def publish_admin_product(
    product_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.products.publish")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProductResponse:
    """Publish product to the public website."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _product_service.set_publish_state(
        db_session,
        admin_user=principal.user,
        product_id=product_id,
        target_status="published",
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/{product_id}/unpublish",
    response_model=ProductResponse,
    status_code=status.HTTP_200_OK,
)
async def unpublish_admin_product(
    product_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.products.publish")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProductResponse:
    """Revert product back to draft."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _product_service.set_publish_state(
        db_session,
        admin_user=principal.user,
        product_id=product_id,
        target_status="draft",
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/{product_id}/archive",
    response_model=ProductResponse,
    status_code=status.HTTP_200_OK,
)
async def archive_admin_product(
    product_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.products.delete")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProductResponse:
    """Archive product safely without destroying audit references."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _product_service.set_publish_state(
        db_session,
        admin_user=principal.user,
        product_id=product_id,
        target_status="archived",
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/{product_id}/feature",
    response_model=ProductResponse,
    status_code=status.HTTP_200_OK,
)
async def feature_admin_product(
    product_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.products.feature")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProductResponse:
    """Mark product as featured on the public website."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _product_service.set_featured_state(
        db_session,
        admin_user=principal.user,
        product_id=product_id,
        featured=True,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/{product_id}/unfeature",
    response_model=ProductResponse,
    status_code=status.HTTP_200_OK,
)
async def unfeature_admin_product(
    product_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.products.feature")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProductResponse:
    """Remove featured status from product."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _product_service.set_featured_state(
        db_session,
        admin_user=principal.user,
        product_id=product_id,
        featured=False,
        request_id=req_id,
        ip_address=ip,
    )


# --- Admin Product Media Endpoints ---


@router.post(
    "/{product_id}/images",
    response_model=ProductImageResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_product_image(
    product_id: uuid.UUID,
    request: Request,
    file: Annotated[UploadFile, File(...)],
    alt_text: Annotated[str | None, Form()] = None,
    caption: Annotated[str | None, Form()] = None,
    is_primary: Annotated[bool, Form()] = False,
    display_order: Annotated[int, Form()] = 0,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.media.manage")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProductImageResponse:
    """Upload a product image privately and generate server-side Pillow watermark derivative."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    raw_bytes = await file.read()
    return await _product_service.upload_product_image(
        db_session,
        admin_user=principal.user,
        product_id=product_id,
        file_bytes=raw_bytes,
        filename=file.filename or "product.png",
        content_type=file.content_type or "application/octet-stream",
        metadata=ProductImageCreate(
            alt_text=alt_text,
            caption=caption,
            is_primary=is_primary,
            display_order=display_order,
        ),
        storage=_get_storage(request, settings),
        bucket=settings.s3_uploads_bucket,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/{product_id}/images/{image_id}/primary",
    response_model=ProductImageResponse,
    status_code=status.HTTP_200_OK,
)
async def set_primary_product_image(
    product_id: uuid.UUID,
    image_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.media.manage")),
    db_session: AsyncSession = Depends(get_db_session),
) -> ProductImageResponse:
    """Set primary showcase image for a product."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _product_service.set_primary_image(
        db_session,
        admin_user=principal.user,
        product_id=product_id,
        image_id=image_id,
        request_id=req_id,
        ip_address=ip,
    )


@router.delete(
    "/{product_id}/images/{image_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_product_image(
    product_id: uuid.UUID,
    image_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.media.manage")),
    db_session: AsyncSession = Depends(get_db_session),
) -> Response:
    """Remove a product image reference."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    await _product_service.delete_product_image(
        db_session,
        admin_user=principal.user,
        product_id=product_id,
        image_id=image_id,
        request_id=req_id,
        ip_address=ip,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/{product_id}/images/{image_id}/original",
    status_code=status.HTTP_200_OK,
)
async def download_original_product_image(
    product_id: uuid.UUID,
    image_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_permission("admin.media.manage")),
    db_session: AsyncSession = Depends(get_db_session),
) -> Response:
    """Admin-only download of the preserved unwatermarked original image."""
    settings = get_runtime_settings(request)
    data, mime = await _product_service.get_original_image_bytes(
        db_session,
        admin_user=principal.user,
        product_id=product_id,
        image_id=image_id,
        storage=_get_storage(request, settings),
        bucket=settings.s3_uploads_bucket,
    )
    return Response(
        content=data,
        media_type=mime,
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )


# --- Public Featured Product Showcase Endpoints ---


@public_router.get(
    "/categories",
    response_model=list[ProductCategoryResponse],
    status_code=status.HTTP_200_OK,
)
async def list_public_product_categories(
    db_session: AsyncSession = Depends(get_db_session),
) -> list[ProductCategoryResponse]:
    """List active public product categories."""
    return await _product_service.list_categories(db_session)


@public_router.get(
    "",
    response_model=list[ProductPublicResponse],
    status_code=status.HTTP_200_OK,
)
async def list_public_products(
    category_slug: str | None = None,
    featured_only: bool = False,
    search: str | None = None,
    limit: int = Query(default=24, ge=1, le=100),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[ProductPublicResponse]:
    """List published, publicly visible products (zero financial or admin fields)."""
    return await _product_service.list_public_products(
        db_session,
        category_slug=category_slug,
        featured_only=featured_only,
        search=search,
        limit=limit,
    )


@public_router.get(
    "/{id_or_slug}",
    response_model=ProductPublicResponse,
    status_code=status.HTTP_200_OK,
)
async def get_public_product_detail(
    id_or_slug: str,
    db_session: AsyncSession = Depends(get_db_session),
) -> ProductPublicResponse:
    """Retrieve a single published product detail (drafts return 404)."""
    return await _product_service.get_public_product(db_session, id_or_slug=id_or_slug)


@public_router.get(
    "/{product_id}/images/{image_id}/processed",
    status_code=status.HTTP_200_OK,
)
async def get_processed_product_image(
    product_id: uuid.UUID,
    image_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal | None = Depends(get_optional_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> Response:
    """Serve processed watermarked derivative for published products (or admins)."""
    settings = get_runtime_settings(request)
    is_admin = bool(principal and principal.user.account_type in {"admin", "super_admin"})
    data, mime = await _product_service.get_processed_image_bytes(
        db_session,
        product_id=product_id,
        image_id=image_id,
        storage=_get_storage(request, settings),
        bucket=settings.s3_uploads_bucket,
        is_admin=is_admin,
        admin_user_id=principal.user.id if (is_admin and principal) else None,
    )
    return Response(
        content=data,
        media_type=mime,
        headers={
            "Cache-Control": "public, max-age=300",
            "X-Content-Type-Options": "nosniff",
        },
    )
