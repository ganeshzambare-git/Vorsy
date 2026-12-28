"""Add product_categories, products, product_images, and watermark_configs with RLS."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "watermark_configs",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("watermark_type", sa.String(length=20), nullable=False),
        sa.Column("position", sa.String(length=20), nullable=False),
        sa.Column("opacity", sa.Float(), server_default=sa.text("0.45"), nullable=False),
        sa.Column("width_ratio", sa.Float(), server_default=sa.text("0.20"), nullable=False),
        sa.Column("height_ratio", sa.Float(), server_default=sa.text("0.10"), nullable=False),
        sa.Column("margin_x", sa.Integer(), server_default=sa.text("12"), nullable=False),
        sa.Column("margin_y", sa.Integer(), server_default=sa.text("12"), nullable=False),
        sa.Column("rotation", sa.Float(), server_default=sa.text("0.0"), nullable=False),
        sa.Column("is_enabled", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column(
            "application_scope",
            sa.String(length=20),
            server_default=sa.text("'product'"),
            nullable=False,
        ),
        sa.Column("service_slug", sa.String(length=40), nullable=True),
        sa.Column(
            "publication_status",
            sa.String(length=20),
            server_default=sa.text("'active'"),
            nullable=False,
        ),
        sa.Column("version", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column(
            "layers",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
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
        sa.PrimaryKeyConstraint("id", name="pk_watermark_configs"),
        sa.UniqueConstraint("name", name="uq_watermark_configs_name"),
        sa.CheckConstraint(
            "watermark_type IN ('text','logo','sponsor','combined')",
            name="ck_watermark_configs_watermark_type_valid",
        ),
        sa.CheckConstraint(
            "position IN ('top-left','top-right','bottom-left','bottom-right','center')",
            name="ck_watermark_configs_position_valid",
        ),
        sa.CheckConstraint(
            "application_scope IN ('product','service','showcase')",
            name="ck_watermark_configs_application_scope_valid",
        ),
        sa.CheckConstraint(
            "publication_status IN ('draft','active','inactive')",
            name="ck_watermark_configs_publication_status_valid",
        ),
        sa.CheckConstraint(
            "service_slug IS NULL OR service_slug IN ('electrical','media-production','it-solutions')",
            name="ck_watermark_configs_service_slug_valid",
        ),
    )
    op.create_index(
        "ix_watermark_configs_active",
        "watermark_configs",
        ["is_enabled", "publication_status"],
        unique=False,
    )
    op.create_index(
        "ix_watermark_configs_scope",
        "watermark_configs",
        ["application_scope", "publication_status"],
        unique=False,
    )

    op.create_table(
        "product_categories",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("parent_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("slug", sa.String(length=120), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column(
            "service_mode",
            sa.String(length=20),
            server_default=sa.text("'both'"),
            nullable=False,
        ),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("sort_order", sa.Integer(), server_default=sa.text("0"), nullable=False),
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
            ["parent_id"],
            ["product_categories.id"],
            name="fk_product_categories_parent_id_product_categories",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_product_categories"),
        sa.UniqueConstraint("slug", name="uq_product_categories_slug"),
        sa.CheckConstraint(
            "parent_id IS NULL OR parent_id <> id",
            name="ck_product_categories_no_self_parent",
        ),
        sa.CheckConstraint(
            "service_mode IN ('remote','onsite','both')",
            name="ck_product_categories_service_mode_valid",
        ),
    )
    op.create_index(
        "ix_product_categories_parent_active",
        "product_categories",
        ["parent_id", "is_active", "sort_order"],
        unique=False,
    )

    op.create_table(
        "products",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("category_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("subcategory_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("watermark_config_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("sku", sa.String(length=64), nullable=True),
        sa.Column("brand", sa.String(length=120), nullable=True),
        sa.Column("slug", sa.String(length=220), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("short_description", sa.String(length=500), nullable=True),
        sa.Column("full_description", sa.Text(), nullable=True),
        sa.Column("highlights", sa.Text(), nullable=True),
        sa.Column("technical_specifications", sa.Text(), nullable=True),
        sa.Column("features", sa.Text(), nullable=True),
        sa.Column("admin_notes", sa.Text(), nullable=True),
        sa.Column("display_order", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("is_public", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("status", sa.String(length=24), server_default=sa.text("'draft'"), nullable=False),
        sa.Column("featured", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("featured_order", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("featured_heading", sa.String(length=200), nullable=True),
        sa.Column("featured_description", sa.String(length=500), nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("last_updated_by", postgresql.UUID(as_uuid=True), nullable=True),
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
            ["category_id"],
            ["product_categories.id"],
            name="fk_products_category_id_product_categories",
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["subcategory_id"],
            ["product_categories.id"],
            name="fk_products_subcategory_id_product_categories",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["watermark_config_id"],
            ["watermark_configs.id"],
            name="fk_products_watermark_config_id_watermark_configs",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_products"),
        sa.UniqueConstraint("slug", name="uq_products_slug"),
        sa.CheckConstraint(
            "status IN ('draft','published','archived')",
            name="ck_products_status_valid",
        ),
        sa.CheckConstraint("featured_order >= 0", name="ck_products_featured_order_non_negative"),
        sa.CheckConstraint("display_order >= 0", name="ck_products_display_order_non_negative"),
    )
    op.create_index("ix_products_status", "products", ["status"], unique=False)
    op.create_index(
        "ix_products_featured_order", "products", ["featured", "featured_order"], unique=False
    )
    op.create_index("ix_products_category_id", "products", ["category_id"], unique=False)
    op.create_index("ix_products_published_at", "products", ["published_at"], unique=False)

    op.create_table(
        "product_images",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("product_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("original_key", sa.String(length=512), nullable=False),
        sa.Column("processed_key", sa.String(length=512), nullable=True),
        sa.Column("display_order", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("is_primary", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column(
            "watermark_applied", sa.Boolean(), server_default=sa.text("false"), nullable=False
        ),
        sa.Column(
            "sponsor_co_branded", sa.Boolean(), server_default=sa.text("false"), nullable=False
        ),
        sa.Column("watermark_config_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("watermark_version", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column(
            "processing_status",
            sa.String(length=24),
            server_default=sa.text("'pending'"),
            nullable=False,
        ),
        sa.Column("processing_error", sa.Text(), nullable=True),
        sa.Column("width", sa.Integer(), nullable=True),
        sa.Column("height", sa.Integer(), nullable=True),
        sa.Column("mime_type", sa.String(length=128), nullable=False),
        sa.Column("size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("alt_text", sa.String(length=255), nullable=True),
        sa.Column("caption", sa.Text(), nullable=True),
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
            ["product_id"],
            ["products.id"],
            name="fk_product_images_product_id_products",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["watermark_config_id"],
            ["watermark_configs.id"],
            name="fk_product_images_watermark_config_id_watermark_configs",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_product_images"),
        sa.CheckConstraint(
            "processing_status IN ('pending','processed','failed')",
            name="ck_product_images_processing_status_valid",
        ),
    )
    op.create_index(
        "ix_product_images_product_order",
        "product_images",
        ["product_id", "display_order"],
        unique=False,
    )
    op.create_index(
        "ix_product_images_product_primary",
        "product_images",
        ["product_id", "is_primary"],
        unique=False,
    )

    op.execute(
        """
        GRANT SELECT, INSERT, UPDATE, DELETE
        ON TABLE watermark_configs, product_categories, products, product_images
        TO vorksy_app_rw;
        """
    )

    for tbl in ("watermark_configs", "product_categories", "products", "product_images"):
        op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE {tbl} FORCE ROW LEVEL SECURITY;")

    op.execute(
        """
        CREATE POLICY watermark_configs_admin_all
        ON watermark_configs
        FOR ALL
        USING (current_setting('app.current_user_role', true) = 'admin')
        WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
        """
    )

    op.execute(
        """
        CREATE POLICY product_categories_select_all
        ON product_categories
        FOR SELECT
        USING (true);
        """
    )
    op.execute(
        """
        CREATE POLICY product_categories_admin_write
        ON product_categories
        FOR ALL
        USING (current_setting('app.current_user_role', true) = 'admin')
        WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
        """
    )

    op.execute(
        """
        CREATE POLICY products_select_policy
        ON products
        FOR SELECT
        USING (
            current_setting('app.current_user_role', true) = 'admin'
            OR (status = 'published' AND is_public = true)
        );
        """
    )
    op.execute(
        """
        CREATE POLICY products_admin_write
        ON products
        FOR ALL
        USING (current_setting('app.current_user_role', true) = 'admin')
        WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
        """
    )

    op.execute(
        """
        CREATE POLICY product_images_select_policy
        ON product_images
        FOR SELECT
        USING (
            current_setting('app.current_user_role', true) = 'admin'
            OR EXISTS (
                SELECT 1
                FROM products p
                WHERE p.id = product_images.product_id
                  AND p.status = 'published'
                  AND p.is_public = true
            )
        );
        """
    )
    op.execute(
        """
        CREATE POLICY product_images_admin_write
        ON product_images
        FOR ALL
        USING (current_setting('app.current_user_role', true) = 'admin')
        WITH CHECK (current_setting('app.current_user_role', true) = 'admin');
        """
    )


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS product_images_admin_write ON product_images;")
    op.execute("DROP POLICY IF EXISTS product_images_select_policy ON product_images;")
    op.execute("DROP POLICY IF EXISTS products_admin_write ON products;")
    op.execute("DROP POLICY IF EXISTS products_select_policy ON products;")
    op.execute("DROP POLICY IF EXISTS product_categories_admin_write ON product_categories;")
    op.execute("DROP POLICY IF EXISTS product_categories_select_all ON product_categories;")
    op.execute("DROP POLICY IF EXISTS watermark_configs_admin_all ON watermark_configs;")

    op.drop_table("product_images")
    op.drop_table("products")
    op.drop_table("product_categories")
    op.drop_table("watermark_configs")
