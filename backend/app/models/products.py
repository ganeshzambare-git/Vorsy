"""Products, product categories, and product images ORM models."""

import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class ProductCategory(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Service categories and subcategories for featured products."""

    __tablename__ = "product_categories"
    __table_args__ = (
        CheckConstraint("parent_id IS NULL OR parent_id <> id", name="no_self_parent"),
        CheckConstraint("service_mode IN ('remote','onsite','both')", name="service_mode_valid"),
        Index("ix_product_categories_parent_active", "parent_id", "is_active", "sort_order"),
    )

    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("product_categories.id", ondelete="RESTRICT"),
        nullable=True,
    )
    slug: Mapped[str] = mapped_column(String(120), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    service_mode: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default=text("'both'")
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("true")
    )
    sort_order: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )


class Product(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Featured product listings showcased on the public website (no financial fields)."""

    __tablename__ = "products"
    __table_args__ = (
        CheckConstraint("status IN ('draft','published','archived')", name="status_valid"),
        CheckConstraint("featured_order >= 0", name="featured_order_non_negative"),
        CheckConstraint("display_order >= 0", name="display_order_non_negative"),
        Index("ix_products_status", "status"),
        Index("ix_products_featured_order", "featured", "featured_order"),
        Index("ix_products_category_id", "category_id"),
        Index("ix_products_published_at", "published_at"),
    )

    category_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("product_categories.id", ondelete="RESTRICT"),
        nullable=False,
    )
    subcategory_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("product_categories.id", ondelete="SET NULL"),
        nullable=True,
    )
    watermark_config_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("watermark_configs.id", ondelete="SET NULL"),
        nullable=True,
    )
    sku: Mapped[str | None] = mapped_column(String(64), nullable=True)
    brand: Mapped[str | None] = mapped_column(String(120), nullable=True)
    slug: Mapped[str] = mapped_column(String(220), nullable=False, unique=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    short_description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    full_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    highlights: Mapped[str | None] = mapped_column(Text, nullable=True)
    technical_specifications: Mapped[str | None] = mapped_column(Text, nullable=True)
    features: Mapped[str | None] = mapped_column(Text, nullable=True)
    admin_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    display_order: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    is_public: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("true")
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'draft'")
    )
    featured: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    featured_order: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    featured_heading: Mapped[str | None] = mapped_column(String(200), nullable=True)
    featured_description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    last_updated_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )


class ProductImage(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Product images with private original key, processed derivative, and watermark tracking."""

    __tablename__ = "product_images"
    __table_args__ = (
        CheckConstraint(
            "processing_status IN ('pending','processed','failed')",
            name="processing_status_valid",
        ),
        Index("ix_product_images_product_order", "product_id", "display_order"),
        Index("ix_product_images_product_primary", "product_id", "is_primary"),
    )

    product_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("products.id", ondelete="CASCADE"), nullable=False
    )
    original_key: Mapped[str] = mapped_column(String(512), nullable=False)
    processed_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    display_order: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    is_primary: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    watermark_applied: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    sponsor_co_branded: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    watermark_config_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("watermark_configs.id", ondelete="SET NULL"),
        nullable=True,
    )
    watermark_version: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("1")
    )
    processing_status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'pending'")
    )
    processing_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    mime_type: Mapped[str] = mapped_column(String(128), nullable=False)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    alt_text: Mapped[str | None] = mapped_column(String(255), nullable=True)
    caption: Mapped[str | None] = mapped_column(Text, nullable=True)
