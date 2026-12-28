"""Centralized watermark configuration ORM model."""

import uuid
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Float,
    Index,
    Integer,
    String,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class WatermarkConfig(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Centralized watermark configuration for product, service, and showcase images."""

    __tablename__ = "watermark_configs"
    __table_args__ = (
        CheckConstraint(
            "watermark_type IN ('text','logo','sponsor','combined')",
            name="watermark_type_valid",
        ),
        CheckConstraint(
            "position IN ('top-left','top-right','bottom-left','bottom-right','center')",
            name="position_valid",
        ),
        CheckConstraint(
            "application_scope IN ('product','service','showcase')",
            name="application_scope_valid",
        ),
        CheckConstraint(
            "publication_status IN ('draft','active','inactive')",
            name="publication_status_valid",
        ),
        CheckConstraint(
            "service_slug IS NULL "
            "OR service_slug IN ('electrical','media-production','it-solutions')",
            name="service_slug_valid",
        ),
        Index("ix_watermark_configs_active", "is_enabled", "publication_status"),
        Index("ix_watermark_configs_scope", "application_scope", "publication_status"),
    )

    name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    watermark_type: Mapped[str] = mapped_column(String(20), nullable=False)
    position: Mapped[str] = mapped_column(String(20), nullable=False)
    opacity: Mapped[float] = mapped_column(
        Float, nullable=False, server_default=text("0.45")
    )
    width_ratio: Mapped[float] = mapped_column(
        Float, nullable=False, server_default=text("0.20")
    )
    height_ratio: Mapped[float] = mapped_column(
        Float, nullable=False, server_default=text("0.10")
    )
    margin_x: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("12")
    )
    margin_y: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("12")
    )
    rotation: Mapped[float] = mapped_column(
        Float, nullable=False, server_default=text("0.0")
    )
    is_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("true")
    )
    application_scope: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default=text("'product'")
    )
    service_slug: Mapped[str | None] = mapped_column(String(40), nullable=True)
    publication_status: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default=text("'active'")
    )
    version: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("1")
    )
    layers: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )
    created_by: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), nullable=False)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        PGUUID(as_uuid=True), nullable=True
    )
