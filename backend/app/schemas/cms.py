"""Pydantic v2 schemas for Admin Homepage CMS & Public Announcement Config."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class HomepageCmsUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    hero_headline: str = Field(..., min_length=4, max_length=240)
    hero_subheadline: str = Field(..., min_length=10, max_length=1500)
    hero_primary_cta_label: str = Field(..., min_length=2, max_length=80)
    hero_secondary_cta_label: str = Field(..., min_length=2, max_length=80)
    hero_image_url: str | None = Field(default=None, max_length=512)
    fee_announcement_title: str = Field(..., min_length=2, max_length=160)
    fee_announcement_description: str = Field(..., min_length=10, max_length=1500)
    referral_title: str = Field(..., min_length=2, max_length=160)
    referral_description: str = Field(..., min_length=10, max_length=1500)
    referral_badge_text: str = Field(..., min_length=2, max_length=64)
    offers_banner_title: str = Field(..., min_length=2, max_length=160)
    offers_banner_description: str = Field(..., min_length=10, max_length=1500)
    offers_badge_text: str = Field(..., min_length=2, max_length=64)
    extra_sections: dict[str, Any] = Field(default_factory=dict)


class HomepageCmsPublicResponse(BaseModel):
    status: str
    version: int
    platform_fee_percent: float
    platform_fee_bps: int
    hero_headline: str
    hero_subheadline: str
    hero_primary_cta_label: str
    hero_secondary_cta_label: str
    hero_image_url: str | None = None
    fee_announcement_title: str
    fee_announcement_description: str
    referral_title: str
    referral_description: str
    referral_badge_text: str
    offers_banner_title: str
    offers_banner_description: str
    offers_badge_text: str
    extra_sections: dict[str, Any] = Field(default_factory=dict)
    published_at: datetime | None = None


class HomepageCmsAdminResponse(HomepageCmsPublicResponse):
    id: str
    slug: str
    updated_by: str | None = None
    published_by: str | None = None
    updated_at: datetime


class HomepageCmsRevisionResponse(BaseModel):
    id: str
    version: int
    action: str
    snapshot: dict[str, Any]
    actor_user_id: str
    created_at: datetime


class ServiceReviewCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reviewer_name: str = Field(..., min_length=2, max_length=80)
    role_label: str = Field(..., min_length=2, max_length=80)
    service_vertical: Literal["electrical", "media_production", "it_solutions"]
    rating: int = Field(..., ge=1, le=5)
    quote: str = Field(..., min_length=10, max_length=600)


class ServiceReviewResponse(BaseModel):
    id: str
    reviewer_name: str
    role_label: str
    service_vertical: str
    rating: int
    quote: str
    created_at: datetime
