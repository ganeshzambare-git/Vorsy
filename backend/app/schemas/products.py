"""Pydantic v2 schemas for Admin Featured Product Management & Watermark Configuration."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class StrictSchema(BaseModel):
    """Base schema rejecting unknown extra properties."""

    model_config = ConfigDict(extra="forbid")


# --- Product Category Schemas ---


class ProductCategoryCreate(StrictSchema):
    name: str = Field(..., min_length=1, max_length=120)
    slug: str = Field(..., min_length=1, max_length=120, pattern=r"^[a-z0-9-]+$")
    description: str | None = Field(default=None, max_length=500)
    service_mode: Literal["remote", "onsite", "both"] = "both"
    sort_order: int = Field(default=0, ge=0)
    is_active: bool = True
    parent_id: str | None = None


class ProductCategoryResponse(BaseModel):
    id: str
    parent_id: str | None = None
    slug: str
    name: str
    description: str | None = None
    service_mode: str
    is_active: bool
    sort_order: int
    created_at: datetime
    updated_at: datetime


# --- Product Schemas ---


class ProductCreate(StrictSchema):
    category_id: str
    subcategory_id: str | None = None
    watermark_config_id: str | None = None
    sku: str | None = Field(default=None, max_length=64)
    brand: str | None = Field(default=None, max_length=120)
    title: str = Field(..., min_length=1, max_length=200)
    description: str = Field(..., min_length=1, max_length=2000)
    short_description: str | None = Field(default=None, max_length=500)
    full_description: str | None = Field(default=None, max_length=10000)
    highlights: str | None = Field(default=None, max_length=4000)
    technical_specifications: str | None = Field(default=None, max_length=8000)
    features: str | None = Field(default=None, max_length=4000)
    admin_notes: str | None = Field(default=None, max_length=2000)
    display_order: int = Field(default=0, ge=0)
    status: Literal["draft", "published", "archived"] = "draft"
    featured: bool = False
    featured_order: int = Field(default=0, ge=0)
    featured_heading: str | None = Field(default=None, max_length=200)
    featured_description: str | None = Field(default=None, max_length=500)
    is_public: bool = True


class ProductUpdate(StrictSchema):
    category_id: str | None = None
    subcategory_id: str | None = None
    watermark_config_id: str | None = None
    sku: str | None = Field(default=None, max_length=64)
    brand: str | None = Field(default=None, max_length=120)
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, min_length=1, max_length=2000)
    short_description: str | None = Field(default=None, max_length=500)
    full_description: str | None = Field(default=None, max_length=10000)
    highlights: str | None = Field(default=None, max_length=4000)
    technical_specifications: str | None = Field(default=None, max_length=8000)
    features: str | None = Field(default=None, max_length=4000)
    admin_notes: str | None = Field(default=None, max_length=2000)
    display_order: int | None = Field(default=None, ge=0)
    status: Literal["draft", "published", "archived"] | None = None
    featured: bool | None = None
    featured_order: int | None = Field(default=None, ge=0)
    featured_heading: str | None = Field(default=None, max_length=200)
    featured_description: str | None = Field(default=None, max_length=500)
    is_public: bool | None = None


class ProductImageCreate(StrictSchema):
    alt_text: str | None = Field(default=None, max_length=255)
    caption: str | None = Field(default=None, max_length=500)
    is_primary: bool = False
    display_order: int = Field(default=0, ge=0)


class ProductImageResponse(BaseModel):
    id: str
    product_id: str
    original_filename: str
    mime_type: str
    size_bytes: int
    alt_text: str | None = None
    caption: str | None = None
    is_primary: bool
    watermark_applied: bool
    sponsor_co_branded: bool
    watermark_config_id: str | None = None
    watermark_version: int
    processing_status: str
    processing_error: str | None = None
    width: int | None = None
    height: int | None = None
    display_order: int
    processed_url: str
    created_at: datetime


class ProductResponse(BaseModel):
    """Admin product detail response (zero financial fields)."""

    id: str
    slug: str
    sku: str | None = None
    brand: str | None = None
    title: str
    description: str
    short_description: str | None = None
    full_description: str | None = None
    highlights: str | None = None
    technical_specifications: str | None = None
    features: str | None = None
    admin_notes: str | None = None
    category_id: str
    category_slug: str
    category_name: str
    subcategory_id: str | None = None
    watermark_config_id: str | None = None
    display_order: int
    featured: bool
    featured_order: int
    featured_heading: str | None = None
    featured_description: str | None = None
    is_public: bool
    status: str
    created_by: str
    last_updated_by: str | None = None
    created_at: datetime
    updated_at: datetime | None = None
    published_at: datetime | None = None
    image_count: int
    main_image_url: str | None = None
    images: list[ProductImageResponse] = Field(default_factory=list)


class ProductPublicResponse(BaseModel):
    """Public product response excluding admin_notes, internal actor IDs, and financials."""

    id: str
    slug: str
    brand: str | None = None
    title: str
    description: str
    short_description: str | None = None
    full_description: str | None = None
    highlights: str | None = None
    technical_specifications: str | None = None
    features: str | None = None
    category_slug: str
    category_name: str
    featured: bool
    featured_order: int
    featured_heading: str | None = None
    featured_description: str | None = None
    published_at: datetime | None = None
    main_image_url: str | None = None
    images: list[ProductImageResponse] = Field(default_factory=list)


class ProductListResponse(BaseModel):
    items: list[ProductResponse]
    total: int
    page: int
    page_size: int


class ProductDashboardStatsResponse(BaseModel):
    total_products: int
    published_products: int
    draft_products: int
    archived_products: int
    featured_products: int
    unpublished_products: int
    missing_images_count: int
    watermark_errors_count: int
    recently_updated_count: int


# --- Watermark Configuration Schemas ---


class WatermarkLayerSettings(StrictSchema):
    text: str = Field(default="VORKSY", max_length=80)
    font_family: Literal["sans", "mono", "serif"] = "sans"
    font_size: int = Field(default=28, ge=10, le=120)
    font_weight: Literal["normal", "bold"] = "bold"
    text_color: str = Field(default="#FFFFFF", pattern=r"^#[0-9A-Fa-f]{6}$")
    alignment: Literal["left", "center", "right"] = "right"
    logo_asset: Literal["vorksy-full-watermark.png", "vorksy-logo-dark.png"] = (
        "vorksy-full-watermark.png"
    )
    sponsor_enabled: bool = False
    sponsor_name: str = Field(default="Vinay Electrical Parts Provider", max_length=120)
    sponsor_position: Literal[
        "top-left", "top-right", "bottom-left", "bottom-right", "center"
    ] = "bottom-left"
    sponsor_opacity: float = Field(default=0.90, ge=0.05, le=1.0)
    repeat_pattern: bool = False


class WatermarkConfigCreate(StrictSchema):
    name: str = Field(..., min_length=1, max_length=100)
    watermark_type: Literal["text", "logo", "sponsor", "combined"] = "combined"
    position: Literal[
        "top-left", "top-right", "bottom-left", "bottom-right", "center"
    ] = "bottom-right"
    opacity: float = Field(default=0.45, ge=0.05, le=1.0)
    width_ratio: float = Field(default=0.20, ge=0.05, le=0.60)
    height_ratio: float = Field(default=0.10, ge=0.03, le=0.50)
    margin_x: int = Field(default=16, ge=0, le=200)
    margin_y: int = Field(default=16, ge=0, le=200)
    rotation: float = Field(default=0.0, ge=-45.0, le=45.0)
    is_enabled: bool = True
    application_scope: Literal["product", "service", "showcase"] = "product"
    service_slug: Literal["electrical", "media-production", "it-solutions"] | None = None
    publication_status: Literal["draft", "active", "inactive"] = "draft"
    layers: WatermarkLayerSettings = Field(default_factory=WatermarkLayerSettings)


class WatermarkConfigUpdate(StrictSchema):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    watermark_type: Literal["text", "logo", "sponsor", "combined"] | None = None
    position: Literal[
        "top-left", "top-right", "bottom-left", "bottom-right", "center"
    ] | None = None
    opacity: float | None = Field(default=None, ge=0.05, le=1.0)
    width_ratio: float | None = Field(default=None, ge=0.05, le=0.60)
    height_ratio: float | None = Field(default=None, ge=0.03, le=0.50)
    margin_x: int | None = Field(default=None, ge=0, le=200)
    margin_y: int | None = Field(default=None, ge=0, le=200)
    rotation: float | None = Field(default=None, ge=-45.0, le=45.0)
    is_enabled: bool | None = None
    application_scope: Literal["product", "service", "showcase"] | None = None
    service_slug: Literal["electrical", "media-production", "it-solutions"] | None = None
    publication_status: Literal["draft", "active", "inactive"] | None = None
    layers: WatermarkLayerSettings | None = None


class WatermarkConfigResponse(BaseModel):
    id: str
    name: str
    watermark_type: str
    position: str
    opacity: float
    width_ratio: float
    height_ratio: float
    margin_x: int
    margin_y: int
    rotation: float
    is_enabled: bool
    application_scope: str
    service_slug: str | None = None
    publication_status: str
    version: int
    layers: dict[str, Any]
    created_by: str
    updated_by: str | None = None
    created_at: datetime
    updated_at: datetime


class WatermarkPreviewRequest(StrictSchema):
    config_id: str | None = None
    sample_image_id: str | None = None
    service_slug: Literal["electrical", "media-production", "it-solutions"] | None = None
    watermark_type: Literal["text", "logo", "sponsor", "combined"] = "combined"
    position: Literal[
        "top-left", "top-right", "bottom-left", "bottom-right", "center"
    ] = "bottom-right"
    opacity: float = Field(default=0.45, ge=0.05, le=1.0)
    width_ratio: float = Field(default=0.20, ge=0.05, le=0.60)
    margin_x: int = Field(default=16, ge=0, le=200)
    margin_y: int = Field(default=16, ge=0, le=200)
    rotation: float = Field(default=0.0, ge=-45.0, le=45.0)
    is_enabled: bool = True
    layers: WatermarkLayerSettings = Field(default_factory=WatermarkLayerSettings)


class WatermarkPreviewResponse(BaseModel):
    original_data_url: str
    watermarked_data_url: str
    watermark_applied: bool
    sponsor_co_branded: bool
    sponsor_asset_missing: bool


class ReprocessRequest(StrictSchema):
    config_id: str
    confirm: bool = False
    product_ids: list[str] | None = None


class ReprocessResponse(BaseModel):
    affected_count: int
    processed_count: int
    failed_count: int
    config_version: int
    confirmed: bool
