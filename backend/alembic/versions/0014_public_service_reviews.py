"""Add public service_reviews table for landing page community testimonials.

Revision ID: 0014_public_service_reviews
Revises: 0013_homepage_cms_announcements
Create Date: 2026-12-28 17:25:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0014"
down_revision: str | None = "0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "service_reviews",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("reviewer_name", sa.String(length=80), nullable=False),
        sa.Column("role_label", sa.String(length=80), nullable=False),
        sa.Column("service_vertical", sa.String(length=32), nullable=False),
        sa.Column("rating", sa.Integer(), nullable=False),
        sa.Column("quote", sa.Text(), nullable=False),
        sa.Column(
            "is_published",
            sa.Boolean(),
            server_default=sa.text("true"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("rating >= 1 AND rating <= 5", name="ck_service_reviews_rating"),
        sa.CheckConstraint(
            "service_vertical IN ('electrical','media_production','it_solutions')",
            name="ck_service_reviews_vertical",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_service_reviews"),
    )
    op.create_index("ix_service_reviews_created_at", "service_reviews", ["created_at"])

    op.execute("GRANT SELECT, INSERT ON TABLE service_reviews TO vorksy_app_rw;")
    op.execute("ALTER TABLE service_reviews ENABLE ROW LEVEL SECURITY;")
    op.execute(
        """
        CREATE POLICY service_reviews_public_select ON service_reviews
        FOR SELECT USING (is_published = true OR current_setting('app.current_user_role', true) = 'admin');
        """
    )
    op.execute(
        """
        CREATE POLICY service_reviews_public_insert ON service_reviews
        FOR INSERT WITH CHECK (true);
        """
    )


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS service_reviews_public_insert ON service_reviews;")
    op.execute("DROP POLICY IF EXISTS service_reviews_public_select ON service_reviews;")
    op.drop_index("ix_service_reviews_created_at", table_name="service_reviews")
    op.drop_table("service_reviews")
