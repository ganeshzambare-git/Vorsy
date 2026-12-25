"""Service category response schemas."""

import uuid

from pydantic import BaseModel


class CategoryResponse(BaseModel):
    """Public service category projection."""

    id: uuid.UUID
    slug: str
    name: str
    description: str | None
    service_mode: str
    is_active: bool
    sort_order: int
