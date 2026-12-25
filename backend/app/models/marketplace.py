"""Categories, projects, applications, assignments, and document attachment ORM models."""

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class Category(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Hierarchical service categories and subcategories."""

    __tablename__ = "categories"
    __table_args__ = (
        CheckConstraint("parent_id IS NULL OR parent_id <> id", name="no_self_parent"),
        CheckConstraint("service_mode IN ('remote','onsite','both')", name="service_mode_valid"),
        Index("ix_categories_parent_active", "parent_id", "is_active", "sort_order"),
    )

    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("categories.id", ondelete="RESTRICT"), nullable=True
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


class Project(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Client service projects published to the marketplace."""

    __tablename__ = "projects"
    __table_args__ = (
        CheckConstraint("budget_type IN ('fixed','hourly','milestone')", name="budget_type_valid"),
        CheckConstraint("budget_min_minor >= 0", name="budget_min_non_negative"),
        CheckConstraint("budget_max_minor >= budget_min_minor", name="budget_max_gte_min"),
        CheckConstraint(
            "required_workers >= 1 AND required_workers <= 100",
            name="required_workers_range",
        ),
        CheckConstraint(
            "filled_workers >= 0 AND filled_workers <= required_workers",
            name="filled_workers_lte_required",
        ),
        CheckConstraint("service_mode IN ('remote','onsite','hybrid')", name="service_mode_valid"),
        CheckConstraint(
            "status IN ('draft','pending_review','open','paused',"
            "'in_progress','completed','cancelled','rejected','expired')",
            name="status_valid",
        ),
        CheckConstraint(
            "moderation_status IN ('pending','approved','changes_requested',"
            "'rejected','suspended')",
            name="moderation_status_valid",
        ),
        Index(
            "ix_projects_discovery",
            "status",
            "moderation_status",
            "category_id",
            text("published_at DESC"),
        ),
        Index("ix_projects_client_status", "client_id", "status"),
        Index(
            "ix_projects_moderation_pending_submitted",
            "moderation_status",
            "submitted_at",
            postgresql_where=text("status = 'pending_review' AND deleted_at IS NULL"),
        ),
        Index(
            "ix_projects_title_trgm",
            "title",
            postgresql_using="gin",
            postgresql_ops={"title": "gin_trgm_ops"},
        ),
        Index(
            "ix_projects_public_approved_created",
            text("published_at DESC"),
            postgresql_where=text(
                "status = 'open' AND moderation_status = 'approved' AND deleted_at IS NULL"
            ),
        ),
        Index(
            "ix_projects_public_discovery_city_pin",
            "status",
            "moderation_status",
            "category_id",
            "city",
            "postal_code",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index("ix_projects_assigned_reviewer", "assigned_reviewer_id"),
    )

    client_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("client_profiles.id", ondelete="RESTRICT"), nullable=False
    )
    project_ref: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    category_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("categories.id", ondelete="RESTRICT"), nullable=False
    )
    subcategory_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("categories.id", ondelete="RESTRICT"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    scope_of_work: Mapped[str | None] = mapped_column(Text, nullable=True)
    objectives: Mapped[str | None] = mapped_column(Text, nullable=True)
    budget_type: Mapped[str] = mapped_column(String(16), nullable=False)
    budget_min_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    budget_max_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency_code: Mapped[str] = mapped_column(
        String(3), nullable=False, server_default=text("'INR'")
    )
    service_mode: Mapped[str] = mapped_column(
        String(16), nullable=False, server_default=text("'remote'")
    )
    country_code: Mapped[str] = mapped_column(
        String(2), nullable=False, server_default=text("'IN'")
    )
    region_state: Mapped[str | None] = mapped_column(String(100), nullable=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    postal_code: Mapped[str | None] = mapped_column(String(20), nullable=True)
    address_line: Mapped[str | None] = mapped_column(Text, nullable=True)
    latitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    longitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    location_confirmed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    estimated_start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    expected_completion_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    required_skills: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )
    experience_level: Mapped[str | None] = mapped_column(String(32), nullable=True)
    qualifications: Mapped[str | None] = mapped_column(Text, nullable=True)
    additional_requirements: Mapped[str | None] = mapped_column(Text, nullable=True)
    draft_milestones: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )
    completed_steps: Mapped[list[int]] = mapped_column(
        JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )
    privacy_acknowledged: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    terms_acknowledged: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'draft'")
    )
    moderation_status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'pending'")
    )
    application_deadline_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    required_workers: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("1")
    )
    filled_workers: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    assigned_reviewer_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    assigned_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("1"))


class Application(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Freelancer proposals submitted to open projects."""

    __tablename__ = "applications"
    __table_args__ = (
        CheckConstraint("proposed_amount_minor >= 0", name="proposed_amount_non_negative"),
        CheckConstraint("estimated_days > 0", name="estimated_days_positive"),
        CheckConstraint(
            "status IN ('submitted','shortlisted','accepted','rejected','withdrawn')",
            name="status_valid",
        ),
        Index(
            "uq_applications_project_freelancer",
            "project_id",
            "freelancer_id",
            unique=True,
            postgresql_where=text("status <> 'withdrawn'"),
        ),
        Index("ix_applications_project_status", "project_id", "status"),
        Index("ix_applications_freelancer_status", "freelancer_id", "status"),
    )

    project_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("projects.id", ondelete="RESTRICT"), nullable=False
    )
    freelancer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("freelancer_profiles.id", ondelete="RESTRICT"),
        nullable=False,
    )
    cover_letter: Mapped[str] = mapped_column(Text, nullable=False)
    proposed_amount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency_code: Mapped[str] = mapped_column(
        String(3), nullable=False, server_default=text("'INR'")
    )
    estimated_days: Mapped[int] = mapped_column(Integer, nullable=False)
    availability_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'submitted'")
    )
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Assignment(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Formal freelancer allocation/selection for a project."""

    __tablename__ = "assignments"
    __table_args__ = (
        CheckConstraint(
            "status IN ('offered','accepted','declined','active','cancelled','completed')",
            name="status_valid",
        ),
        Index(
            "uq_assignments_active_project_freelancer",
            "project_id",
            "freelancer_id",
            unique=True,
            postgresql_where=text("status IN ('offered','accepted','active')"),
        ),
        Index("ix_assignments_project_status", "project_id", "status"),
    )

    project_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("projects.id", ondelete="RESTRICT"), nullable=False
    )
    application_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("applications.id", ondelete="RESTRICT"), unique=True
    )
    freelancer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("freelancer_profiles.id", ondelete="RESTRICT"),
        nullable=False,
    )
    assigned_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'offered'")
    )
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class DocumentAttachment(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Secure registry for uploaded documents and images with malware scan tracking."""

    __tablename__ = "document_attachments"
    __table_args__ = (
        CheckConstraint(
            "entity_type IN ('project','application','portfolio',"
            "'milestone_submission','dispute','kyc_verification')",
            name="entity_type_valid",
        ),
        CheckConstraint("size_bytes > 0", name="size_bytes_positive"),
        CheckConstraint(
            "scan_status IN ('pending','scanning','clean','infected','failed')",
            name="scan_status_valid",
        ),
        Index("ix_document_attachments_entity", "entity_type", "entity_id"),
        Index("ix_document_attachments_uploader", "uploader_user_id"),
        Index(
            "ix_document_attachments_clean_entity",
            "entity_type",
            "entity_id",
            postgresql_where=text("scan_status = 'clean' AND deleted_at IS NULL"),
        ),
    )

    uploader_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    entity_type: Mapped[str] = mapped_column(String(32), nullable=False)
    entity_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    storage_bucket: Mapped[str] = mapped_column(String(128), nullable=False)
    object_key: Mapped[str] = mapped_column(String(512), nullable=False, unique=True)
    quarantine_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    clean_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    processed_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(128), nullable=False)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    sha256_checksum: Mapped[str] = mapped_column(String(64), nullable=False)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    watermark_applied: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    sponsor_co_branded: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    scan_status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'pending'")
    )
    scan_details: Mapped[str | None] = mapped_column(Text, nullable=True)
    scanned_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_public: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
