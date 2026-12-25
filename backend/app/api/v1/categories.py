"""Public service-category retrieval endpoints."""

import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db_session
from app.exceptions import NotFoundError
from app.models.marketplace import Category
from app.schemas.categories import CategoryResponse

router = APIRouter(prefix="/categories", tags=["categories"])


def _to_category_response(row: Category) -> CategoryResponse:
    return CategoryResponse(
        id=row.id,
        slug=row.slug,
        name=row.name,
        description=row.description,
        service_mode=row.service_mode,
        is_active=row.is_active,
        sort_order=row.sort_order,
    )


@router.get("", response_model=list[CategoryResponse], status_code=status.HTTP_200_OK)
async def list_categories(
    include_inactive: bool = False,
    db_session: AsyncSession = Depends(get_db_session),
) -> list[CategoryResponse]:
    """List marketplace service categories ordered by display order."""
    stmt = select(Category).order_by(Category.sort_order.asc(), Category.name.asc())
    if not include_inactive:
        stmt = stmt.where(Category.is_active.is_(True))
    rows = (await db_session.execute(stmt)).scalars().all()
    return [_to_category_response(row) for row in rows]


@router.get(
    "/{category_id}",
    response_model=CategoryResponse,
    status_code=status.HTTP_200_OK,
)
async def get_category(
    category_id: uuid.UUID,
    db_session: AsyncSession = Depends(get_db_session),
) -> CategoryResponse:
    """Retrieve a single marketplace service category by UUID."""
    row = (
        await db_session.execute(select(Category).where(Category.id == category_id))
    ).scalar_one_or_none()
    if row is None:
        raise NotFoundError("Service category not found.", code="CATEGORY_NOT_FOUND")
    return _to_category_response(row)
