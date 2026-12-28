"""Public service review / community testimonial ORM model."""

from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, Index, Integer, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, UUIDPrimaryKeyMixin


class ServiceReview(UUIDPrimaryKeyMixin, Base):
    """User-submitted public review of VORKSY services displayed on the landing page."""

    __tablename__ = "service_reviews"
    __table_args__ = (
        CheckConstraint("rating >= 1 AND rating <= 5", name="rating"),
        CheckConstraint(
            "service_vertical IN ('electrical','media_production','it_solutions')",
            name="vertical",
        ),
        Index("ix_service_reviews_created_at", "created_at"),
    )

    reviewer_name: Mapped[str] = mapped_column(String(80), nullable=False)
    role_label: Mapped[str] = mapped_column(String(80), nullable=False)
    service_vertical: Mapped[str] = mapped_column(String(32), nullable=False)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    quote: Mapped[str] = mapped_column(Text, nullable=False)
    is_published: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("true")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )
