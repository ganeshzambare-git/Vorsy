"""block7_admin_assignment_watermark

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-25 18:45:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0008"
down_revision: str | Sequence[str] | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add admin reviewer assignment columns on projects and watermark metadata on attachments."""
    op.add_column(
        "projects",
        sa.Column("assigned_reviewer_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.add_column(
        "projects",
        sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_foreign_key(
        op.f("fk_projects_assigned_reviewer_id_users"),
        "projects",
        "users",
        ["assigned_reviewer_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "ix_projects_assigned_reviewer",
        "projects",
        ["assigned_reviewer_id"],
        unique=False,
    )

    op.add_column(
        "document_attachments",
        sa.Column("processed_key", sa.String(length=512), nullable=True),
    )
    op.add_column(
        "document_attachments",
        sa.Column(
            "watermark_applied",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )
    op.add_column(
        "document_attachments",
        sa.Column(
            "sponsor_co_branded",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )


def downgrade() -> None:
    """Remove admin reviewer assignment and watermark metadata columns."""
    op.drop_column("document_attachments", "sponsor_co_branded")
    op.drop_column("document_attachments", "watermark_applied")
    op.drop_column("document_attachments", "processed_key")

    op.drop_index("ix_projects_assigned_reviewer", table_name="projects")
    op.drop_constraint(
        op.f("fk_projects_assigned_reviewer_id_users"), "projects", type_="foreignkey"
    )
    op.drop_column("projects", "assigned_at")
    op.drop_column("projects", "assigned_reviewer_id")
