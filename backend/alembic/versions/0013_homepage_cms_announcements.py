"""Add homepage_cms_contents and homepage_cms_revisions tables with RLS."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "homepage_cms_contents",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("slug", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=24), server_default=sa.text("'draft'"), nullable=False),
        sa.Column("version", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column("hero_headline", sa.String(length=240), nullable=False),
        sa.Column("hero_subheadline", sa.Text(), nullable=False),
        sa.Column("hero_primary_cta_label", sa.String(length=80), nullable=False),
        sa.Column("hero_secondary_cta_label", sa.String(length=80), nullable=False),
        sa.Column("hero_image_url", sa.String(length=512), nullable=True),
        sa.Column("fee_announcement_title", sa.String(length=160), nullable=False),
        sa.Column("fee_announcement_description", sa.Text(), nullable=False),
        sa.Column("referral_title", sa.String(length=160), nullable=False),
        sa.Column("referral_description", sa.Text(), nullable=False),
        sa.Column("referral_badge_text", sa.String(length=64), nullable=False),
        sa.Column("offers_banner_title", sa.String(length=160), nullable=False),
        sa.Column("offers_banner_description", sa.Text(), nullable=False),
        sa.Column("offers_badge_text", sa.String(length=64), nullable=False),
        sa.Column(
            "extra_sections",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("published_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id", name="pk_homepage_cms_contents"),
        sa.UniqueConstraint("slug", name="uq_homepage_cms_contents_slug"),
        sa.CheckConstraint(
            "status IN ('draft','published')",
            name="ck_homepage_cms_contents_status_valid",
        ),
    )
    op.create_index("ix_homepage_cms_status", "homepage_cms_contents", ["status"], unique=False)

    op.create_table(
        "homepage_cms_revisions",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("cms_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("action", sa.String(length=32), nullable=False),
        sa.Column("snapshot", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("actor_user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["cms_id"],
            ["homepage_cms_contents.id"],
            name="fk_homepage_cms_revisions_cms_id_homepage_cms_contents",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_homepage_cms_revisions"),
        sa.CheckConstraint(
            "action IN ('draft_saved','published','rolled_back')",
            name="ck_homepage_cms_revisions_action_valid",
        ),
    )
    op.create_index(
        "ix_homepage_cms_revisions_cms_version",
        "homepage_cms_revisions",
        ["cms_id", "version"],
        unique=False,
    )

    op.execute(
        """
        GRANT SELECT, INSERT, UPDATE, DELETE
        ON TABLE homepage_cms_contents, homepage_cms_revisions
        TO vorksy_app_rw;
        """
    )

    for tbl in ("homepage_cms_contents", "homepage_cms_revisions"):
        op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE {tbl} FORCE ROW LEVEL SECURITY;")

    op.execute(
        """
        CREATE POLICY homepage_cms_contents_select
        ON homepage_cms_contents
        FOR SELECT
        USING (
            current_setting('app.current_user_role', true) = 'admin'
            OR status = 'published'
        );
        """
    )
    op.execute(
        """
        CREATE POLICY homepage_cms_contents_admin_write
        ON homepage_cms_contents
        FOR ALL
        USING (current_setting('app.current_user_role', true) = 'admin')
        WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
        """
    )

    op.execute(
        """
        CREATE POLICY homepage_cms_revisions_admin_all
        ON homepage_cms_revisions
        FOR ALL
        USING (current_setting('app.current_user_role', true) = 'admin')
        WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
        """
    )


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS homepage_cms_revisions_admin_all ON homepage_cms_revisions;")
    op.execute("DROP POLICY IF EXISTS homepage_cms_contents_admin_write ON homepage_cms_contents;")
    op.execute("DROP POLICY IF EXISTS homepage_cms_contents_select ON homepage_cms_contents;")
    op.drop_table("homepage_cms_revisions")
    op.drop_table("homepage_cms_contents")
