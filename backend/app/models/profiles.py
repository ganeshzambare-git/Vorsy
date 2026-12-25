"""Client and freelancer profile, skill, portfolio, and service-location ORM models."""

import uuid
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class ClientProfile(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Client/organization profile and verification metadata."""

    __tablename__ = "client_profiles"
    __table_args__ = (
        CheckConstraint(
            "client_type IN ('individual','business','agency')",
            name="client_type_valid",
        ),
        CheckConstraint(
            "verification_status IN ('unverified','pending','verified','rejected')",
            name="verification_status_valid",
        ),
        CheckConstraint("avg_rating >= 0 AND avg_rating <= 5", name="avg_rating_range"),
        CheckConstraint("total_reviews >= 0", name="total_reviews_non_negative"),
        Index("ix_client_profiles_country_city", "country_code", "city"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, unique=True
    )
    display_name: Mapped[str] = mapped_column(String(150), nullable=False)
    company_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    contact_person: Mapped[str | None] = mapped_column(String(150), nullable=True)
    client_type: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default=text("'individual'")
    )
    business_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    bio: Mapped[str | None] = mapped_column(Text, nullable=True)
    country_code: Mapped[str] = mapped_column(
        String(2), nullable=False, server_default=text("'IN'")
    )
    region_state: Mapped[str | None] = mapped_column(String(100), nullable=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    postal_code: Mapped[str | None] = mapped_column(String(20), nullable=True)
    business_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    website_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    gstin: Mapped[str | None] = mapped_column(String(15), nullable=True)
    tax_id_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    tax_id_last4: Mapped[str | None] = mapped_column(String(8), nullable=True)
    avatar_attachment_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey(
            "document_attachments.id",
            ondelete="SET NULL",
            name="fk_client_profiles_avatar_att",
        ),
        nullable=True,
    )
    share_phone_on_apply: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    share_address_on_apply: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    verification_status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'unverified'")
    )
    avg_rating: Mapped[Decimal] = mapped_column(
        Numeric(3, 2), nullable=False, server_default=text("0.00")
    )
    total_reviews: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )


class FreelancerProfile(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Freelancer marketplace profile, rates, availability, and KYC state."""

    __tablename__ = "freelancer_profiles"
    __table_args__ = (
        CheckConstraint(
            "hourly_rate_minor IS NULL OR hourly_rate_minor >= 0",
            name="hourly_rate_non_negative",
        ),
        CheckConstraint(
            "experience_years >= 0 AND experience_years <= 70",
            name="experience_years_range",
        ),
        CheckConstraint(
            "availability_status IN ('available','limited','unavailable')",
            name="availability_status_valid",
        ),
        CheckConstraint(
            "kyc_status IN ('unverified','pending','verified','rejected')",
            name="kyc_status_valid",
        ),
        CheckConstraint(
            "worker_specialization IS NULL OR worker_specialization IN "
            "('electrical','media_production','it_solutions')",
            name="worker_specialization_valid",
        ),
        CheckConstraint("avg_rating >= 0 AND avg_rating <= 5", name="avg_rating_range"),
        CheckConstraint("total_reviews >= 0", name="total_reviews_non_negative"),
        CheckConstraint("completed_contracts_count >= 0", name="completed_contracts_non_negative"),
        Index(
            "ix_freelancer_profiles_specialization",
            "worker_specialization",
        ),
        Index(
            "ix_freelancer_profiles_category_avail",
            "primary_category_id",
            "availability_status",
        ),
        Index(
            "ix_freelancer_profiles_headline_trgm",
            "headline",
            postgresql_using="gin",
            postgresql_ops={"headline": "gin_trgm_ops"},
        ),
        Index(
            "ix_freelancer_profiles_discoverable",
            text("avg_rating DESC"),
            text("completed_contracts_count DESC"),
            postgresql_where=text("availability_status <> 'unavailable'"),
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, unique=True
    )
    headline: Mapped[str] = mapped_column(String(160), nullable=False)
    bio: Mapped[str | None] = mapped_column(Text, nullable=True)
    avatar_attachment_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey(
            "document_attachments.id",
            ondelete="SET NULL",
            name="fk_freelancer_profiles_avatar_att",
        ),
        nullable=True,
    )
    primary_category_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("categories.id", ondelete="SET NULL"), nullable=True
    )
    worker_specialization: Mapped[str | None] = mapped_column(String(32), nullable=True)
    specialization_locked: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("true")
    )
    hourly_rate_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    currency_code: Mapped[str] = mapped_column(
        String(3), nullable=False, server_default=text("'INR'")
    )
    experience_years: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, server_default=text("0")
    )
    availability_status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'available'")
    )
    kyc_status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default=text("'unverified'")
    )
    payout_ready: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    avg_rating: Mapped[Decimal] = mapped_column(
        Numeric(3, 2), nullable=False, server_default=text("0.00")
    )
    total_reviews: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )
    completed_contracts_count: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )


class Skill(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Canonical marketplace skills dictionary."""

    __tablename__ = "skills"
    __table_args__ = (
        Index(
            "ix_skills_name_trgm",
            "name",
            postgresql_using="gin",
            postgresql_ops={"name": "gin_trgm_ops"},
        ),
    )

    category_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("categories.id", ondelete="SET NULL"), nullable=True
    )
    slug: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("true")
    )


class FreelancerSkill(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Many-to-many freelancer-to-skill mapping with proficiency."""

    __tablename__ = "freelancer_skills"
    __table_args__ = (
        UniqueConstraint("freelancer_id", "skill_id", name="uq_freelancer_skills_pair"),
        CheckConstraint(
            "proficiency IN ('beginner','intermediate','advanced','expert')",
            name="proficiency_valid",
        ),
        CheckConstraint("years_experience >= 0", name="years_experience_non_negative"),
    )

    freelancer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("freelancer_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    skill_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("skills.id", ondelete="RESTRICT"), nullable=False
    )
    proficiency: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default=text("'intermediate'")
    )
    years_experience: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, server_default=text("0")
    )


class FreelancerPortfolioItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Freelancer portfolio case studies and showcase items."""

    __tablename__ = "freelancer_portfolio_items"
    __table_args__ = (
        Index("ix_portfolio_freelancer_order", "freelancer_id", "display_order"),
    )

    freelancer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("freelancer_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    category_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("categories.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    external_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    cover_attachment_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("document_attachments.id", ondelete="SET NULL"),
        nullable=True,
    )
    display_order: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, server_default=text("0")
    )
    is_published: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("true")
    )


class FreelancerServiceLocation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """International-ready geographic and remote coverage for freelancers."""

    __tablename__ = "freelancer_service_locations"
    __table_args__ = (
        CheckConstraint(
            "service_radius_km IS NULL OR service_radius_km >= 0",
            name="service_radius_non_negative",
        ),
        Index("ix_service_locations_geo", "country_code", "region_state", "city"),
        Index("ix_service_locations_freelancer", "freelancer_id"),
    )

    freelancer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("freelancer_profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    country_code: Mapped[str] = mapped_column(
        String(2), nullable=False, server_default=text("'IN'")
    )
    region_state: Mapped[str | None] = mapped_column(String(100), nullable=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    postal_code: Mapped[str | None] = mapped_column(String(20), nullable=True)
    is_remote: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("true")
    )
    service_radius_km: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_primary: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
