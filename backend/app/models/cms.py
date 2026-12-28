"""Admin-controlled Homepage CMS content and revision history ORM models."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class HomepageCmsContent(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Editable homepage announcement & hero configuration with draft/publish workflow."""

    __tablename__ = "homepage_cms_contents"
    __table_args__ = (
        CheckConstraint("status IN ('draft','published')", name="status_valid"),
        Index("ix_homepage_cms_status", "status"),
    )

    slug: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'draft'")
    )
    version: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("1")
    )
    hero_headline: Mapped[str] = mapped_column(String(240), nullable=False)
    hero_subheadline: Mapped[str] = mapped_column(Text, nullable=False)
    hero_primary_cta_label: Mapped[str] = mapped_column(String(80), nullable=False)
    hero_secondary_cta_label: Mapped[str] = mapped_column(String(80), nullable=False)
    hero_image_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    fee_announcement_title: Mapped[str] = mapped_column(String(160), nullable=False)
    fee_announcement_description: Mapped[str] = mapped_column(Text, nullable=False)
    referral_title: Mapped[str] = mapped_column(String(160), nullable=False)
    referral_description: Mapped[str] = mapped_column(Text, nullable=False)
    referral_badge_text: Mapped[str] = mapped_column(String(64), nullable=False)
    offers_banner_title: Mapped[str] = mapped_column(String(160), nullable=False)
    offers_banner_description: Mapped[str] = mapped_column(Text, nullable=False)
    offers_badge_text: Mapped[str] = mapped_column(String(64), nullable=False)
    extra_sections: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )
    updated_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    published_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class HomepageCmsRevision(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Immutable revision snapshots for homepage CMS edits, publishes, and rollbacks."""

    __tablename__ = "homepage_cms_revisions"
    __table_args__ = (
        CheckConstraint(
            "action IN ('draft_saved','published','rolled_back')",
            name="action_valid",
        ),
        Index("ix_homepage_cms_revisions_cms_version", "cms_id", "version"),
    )

    cms_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("homepage_cms_contents.id", ondelete="CASCADE"),
        nullable=False,
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    snapshot: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    actor_user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
