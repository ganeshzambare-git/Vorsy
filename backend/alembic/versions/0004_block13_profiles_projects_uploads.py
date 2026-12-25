"""block13_profiles_projects_uploads

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-15 17:50:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0004"
down_revision: str | Sequence[str] | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add Block 1.3 profile privacy/GSTIN, 8-step project fields, and upload scan columns."""
    # 1. Client profiles extensions
    op.add_column("client_profiles", sa.Column("contact_person", sa.String(length=150), nullable=True))
    op.add_column("client_profiles", sa.Column("business_type", sa.String(length=64), nullable=True))
    op.add_column("client_profiles", sa.Column("region_state", sa.String(length=100), nullable=True))
    op.add_column("client_profiles", sa.Column("postal_code", sa.String(length=20), nullable=True))
    op.add_column("client_profiles", sa.Column("business_address", sa.Text(), nullable=True))
    op.add_column("client_profiles", sa.Column("gstin", sa.String(length=15), nullable=True))
    op.add_column(
        "client_profiles",
        sa.Column("avatar_attachment_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_client_profiles_avatar_att",
        "client_profiles",
        "document_attachments",
        ["avatar_attachment_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.add_column(
        "client_profiles",
        sa.Column(
            "share_phone_on_apply",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "client_profiles",
        sa.Column(
            "share_address_on_apply",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )

    # 2. Freelancer profiles avatar link
    op.add_column(
        "freelancer_profiles",
        sa.Column("avatar_attachment_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_freelancer_profiles_avatar_att",
        "freelancer_profiles",
        "document_attachments",
        ["avatar_attachment_id"],
        ["id"],
        ondelete="SET NULL",
    )

    # 3. Sequence for collision-free VRK-YYYY-NNNNN project references
    op.execute("CREATE SEQUENCE IF NOT EXISTS project_ref_seq START WITH 1 INCREMENT BY 1")
    op.execute("GRANT USAGE, SELECT ON SEQUENCE project_ref_seq TO vorksy_app_rw")

    # 4. Projects 8-step wizard, location, skills, milestones, optimistic version & ref columns
    op.add_column("projects", sa.Column("project_ref", sa.String(length=32), nullable=True))
    op.execute(
        """
        UPDATE projects
        SET project_ref = 'VRK-' || to_char(COALESCE(created_at, now()), 'YYYY') || '-' ||
            lpad(nextval('project_ref_seq')::text, 5, '0')
        WHERE project_ref IS NULL
        """
    )
    op.alter_column("projects", "project_ref", nullable=False)
    op.create_unique_constraint("uq_projects_project_ref", "projects", ["project_ref"])

    op.add_column("projects", sa.Column("subcategory_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_foreign_key(
        "fk_projects_subcategory_id_categories",
        "projects",
        "categories",
        ["subcategory_id"],
        ["id"],
        ondelete="RESTRICT",
    )
    op.add_column("projects", sa.Column("scope_of_work", sa.Text(), nullable=True))
    op.add_column("projects", sa.Column("objectives", sa.Text(), nullable=True))
    op.add_column("projects", sa.Column("region_state", sa.String(length=100), nullable=True))
    op.add_column("projects", sa.Column("postal_code", sa.String(length=20), nullable=True))
    op.add_column("projects", sa.Column("address_line", sa.Text(), nullable=True))
    op.add_column("projects", sa.Column("latitude", sa.Numeric(precision=9, scale=6), nullable=True))
    op.add_column("projects", sa.Column("longitude", sa.Numeric(precision=9, scale=6), nullable=True))
    op.add_column(
        "projects",
        sa.Column(
            "location_confirmed",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column("projects", sa.Column("estimated_start_date", sa.Date(), nullable=True))
    op.add_column("projects", sa.Column("expected_completion_date", sa.Date(), nullable=True))
    op.add_column(
        "projects",
        sa.Column(
            "required_skills",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )
    op.add_column("projects", sa.Column("experience_level", sa.String(length=32), nullable=True))
    op.add_column("projects", sa.Column("qualifications", sa.Text(), nullable=True))
    op.add_column("projects", sa.Column("additional_requirements", sa.Text(), nullable=True))
    op.add_column(
        "projects",
        sa.Column(
            "draft_milestones",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )
    op.add_column(
        "projects",
        sa.Column(
            "completed_steps",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )
    op.add_column(
        "projects",
        sa.Column(
            "privacy_acknowledged",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "projects",
        sa.Column(
            "terms_acknowledged",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column("projects", sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "projects",
        sa.Column("version", sa.Integer(), nullable=False, server_default=sa.text("1")),
    )

    op.drop_constraint("status_valid", "projects", type_="check")
    op.create_check_constraint(
        "status_valid",
        "projects",
        "status IN ('draft','pending_review','open','paused','in_progress','completed','cancelled','rejected','expired')",
    )
    op.create_index(
        "ix_projects_moderation_pending_submitted",
        "projects",
        ["moderation_status", "submitted_at"],
        unique=False,
        postgresql_where=sa.text("status = 'pending_review' AND deleted_at IS NULL"),
    )

    # 5. Document attachments quarantine, clean object tracking, image dimensions & scanning status
    op.add_column("document_attachments", sa.Column("quarantine_key", sa.String(length=512), nullable=True))
    op.add_column("document_attachments", sa.Column("clean_key", sa.String(length=512), nullable=True))
    op.add_column("document_attachments", sa.Column("width", sa.Integer(), nullable=True))
    op.add_column("document_attachments", sa.Column("height", sa.Integer(), nullable=True))
    op.add_column("document_attachments", sa.Column("scan_details", sa.Text(), nullable=True))
    op.drop_constraint("scan_status_valid", "document_attachments", type_="check")
    op.create_check_constraint(
        "scan_status_valid",
        "document_attachments",
        "scan_status IN ('pending','scanning','clean','infected','failed')",
    )


def downgrade() -> None:
    """Revert Block 1.3 profile, project, sequence, and attachment extensions."""
    op.drop_constraint("scan_status_valid", "document_attachments", type_="check")
    op.create_check_constraint(
        "scan_status_valid",
        "document_attachments",
        "scan_status IN ('pending','clean','infected','failed')",
    )
    op.drop_column("document_attachments", "scan_details")
    op.drop_column("document_attachments", "height")
    op.drop_column("document_attachments", "width")
    op.drop_column("document_attachments", "clean_key")
    op.drop_column("document_attachments", "quarantine_key")

    op.drop_index("ix_projects_moderation_pending_submitted", table_name="projects")
    op.drop_constraint("status_valid", "projects", type_="check")
    op.create_check_constraint(
        "status_valid",
        "projects",
        "status IN ('draft','pending_review','open','paused','in_progress','completed','cancelled','rejected')",
    )
    for col in (
        "version",
        "submitted_at",
        "terms_acknowledged",
        "privacy_acknowledged",
        "completed_steps",
        "draft_milestones",
        "additional_requirements",
        "qualifications",
        "experience_level",
        "required_skills",
        "expected_completion_date",
        "estimated_start_date",
        "location_confirmed",
        "longitude",
        "latitude",
        "address_line",
        "postal_code",
        "region_state",
        "objectives",
        "scope_of_work",
    ):
        op.drop_column("projects", col)
    op.drop_constraint("fk_projects_subcategory_id_categories", "projects", type_="foreignkey")
    op.drop_column("projects", "subcategory_id")
    op.drop_constraint("uq_projects_project_ref", "projects", type_="unique")
    op.drop_column("projects", "project_ref")

    op.execute("DROP SEQUENCE IF EXISTS project_ref_seq")

    op.drop_constraint(
        "fk_freelancer_profiles_avatar_att",
        "freelancer_profiles",
        type_="foreignkey",
    )
    op.drop_column("freelancer_profiles", "avatar_attachment_id")

    for col in (
        "share_address_on_apply",
        "share_phone_on_apply",
    ):
        op.drop_column("client_profiles", col)
    op.drop_constraint(
        "fk_client_profiles_avatar_att",
        "client_profiles",
        type_="foreignkey",
    )
    for col in (
        "avatar_attachment_id",
        "gstin",
        "business_address",
        "postal_code",
        "region_state",
        "business_type",
        "contact_person",
    ):
        op.drop_column("client_profiles", col)
