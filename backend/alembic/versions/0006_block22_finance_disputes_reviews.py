"""block22_finance_disputes_reviews

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-20 15:40:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0006"
down_revision: str | Sequence[str] | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add dispute evidence window/splits, blind-review columns, and financial/review RLS."""
    op.add_column(
        "disputes",
        sa.Column(
            "evidence_attachment_ids",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )
    op.add_column(
        "disputes",
        sa.Column("evidence_deadline_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "disputes",
        sa.Column("resolution_split_client_minor", sa.BigInteger(), nullable=True),
    )
    op.add_column(
        "disputes",
        sa.Column("resolution_split_freelancer_minor", sa.BigInteger(), nullable=True),
    )

    op.alter_column(
        "reviews",
        "is_published",
        existing_type=sa.Boolean(),
        existing_nullable=False,
        server_default=sa.text("false"),
    )
    op.add_column(
        "reviews",
        sa.Column("blind_window_ends_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "reviews",
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
    )

    # Allow owning client to read payouts for their own contract milestones (read-only).
    op.execute(
        """
        CREATE POLICY payouts_client_select ON payouts FOR SELECT
        USING (
            EXISTS (
                SELECT 1 FROM milestones m
                JOIN contracts c ON c.id = m.contract_id
                JOIN client_profiles cp ON cp.id = c.client_id
                WHERE m.id = payouts.milestone_id
                  AND cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
        );
        """
    )

    # Extend document_attachments_access_policy so dispute counterparties see clean evidence.
    op.execute("DROP POLICY IF EXISTS document_attachments_access_policy ON document_attachments")
    op.execute(
        """
        CREATE POLICY document_attachments_access_policy ON document_attachments
        USING (
            (is_public = true AND scan_status = 'clean' AND deleted_at IS NULL)
            OR uploader_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
            OR (
                entity_type = 'milestone_submission'
                AND scan_status = 'clean'
                AND deleted_at IS NULL
                AND EXISTS (
                    SELECT 1 FROM milestone_submissions ms
                    JOIN milestones m ON m.id = ms.milestone_id
                    JOIN contracts c ON c.id = m.contract_id
                    JOIN client_profiles cp ON cp.id = c.client_id
                    WHERE ms.id = document_attachments.entity_id
                      AND cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                )
            )
            OR (
                entity_type = 'dispute'
                AND scan_status = 'clean'
                AND deleted_at IS NULL
                AND EXISTS (
                    SELECT 1 FROM disputes d
                    JOIN contracts c ON c.id = d.contract_id
                    LEFT JOIN client_profiles cp ON cp.id = c.client_id
                    LEFT JOIN freelancer_profiles fp ON fp.id = c.freelancer_id
                    WHERE d.id = document_attachments.entity_id
                      AND (
                          cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                          OR fp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                      )
                )
            )
        )
        WITH CHECK (
            uploader_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )

    # Enable strict RLS on reviews (14-day blind window visibility + moderation protection)
    op.execute("ALTER TABLE reviews ENABLE ROW LEVEL SECURITY")
    op.execute(
        """
        CREATE POLICY reviews_select_policy ON reviews FOR SELECT
        USING (
            (is_published = true AND moderated_status = 'visible')
            OR reviewer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )
    op.execute(
        """
        CREATE POLICY reviews_insert_policy ON reviews FOR INSERT
        WITH CHECK (
            reviewer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )
    op.execute(
        """
        CREATE POLICY reviews_update_policy ON reviews FOR UPDATE
        USING (
            reviewer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR EXISTS (
                SELECT 1 FROM contracts c
                LEFT JOIN client_profiles cp ON cp.id = c.client_id
                LEFT JOIN freelancer_profiles fp ON fp.id = c.freelancer_id
                WHERE c.id = reviews.contract_id
                  AND (
                      cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                      OR fp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                  )
            )
            OR current_setting('app.current_user_role', true) = 'admin'
        )
        WITH CHECK (
            reviewer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR EXISTS (
                SELECT 1 FROM contracts c
                LEFT JOIN client_profiles cp ON cp.id = c.client_id
                LEFT JOIN freelancer_profiles fp ON fp.id = c.freelancer_id
                WHERE c.id = reviews.contract_id
                  AND (
                      cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                      OR fp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                  )
            )
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )

    # Protect payment_gateway_events under RLS (admin / webhook processor only)
    op.execute("ALTER TABLE payment_gateway_events ENABLE ROW LEVEL SECURITY")
    op.execute(
        """
        CREATE POLICY payment_gateway_events_policy ON payment_gateway_events
        USING (
            current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        )
        WITH CHECK (
            current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        );
        """
    )


def downgrade() -> None:
    """Revert Block 2.2 schema and RLS additions."""
    op.execute("DROP POLICY IF EXISTS payment_gateway_events_policy ON payment_gateway_events")
    op.execute("ALTER TABLE payment_gateway_events DISABLE ROW LEVEL SECURITY")

    op.execute("DROP POLICY IF EXISTS reviews_update_policy ON reviews")
    op.execute("DROP POLICY IF EXISTS reviews_insert_policy ON reviews")
    op.execute("DROP POLICY IF EXISTS reviews_select_policy ON reviews")
    op.execute("ALTER TABLE reviews DISABLE ROW LEVEL SECURITY")

    op.execute("DROP POLICY IF EXISTS document_attachments_access_policy ON document_attachments")
    op.execute(
        """
        CREATE POLICY document_attachments_access_policy ON document_attachments
        USING (
            (is_public = true AND scan_status = 'clean' AND deleted_at IS NULL)
            OR uploader_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
            OR (
                entity_type = 'milestone_submission'
                AND scan_status = 'clean'
                AND deleted_at IS NULL
                AND EXISTS (
                    SELECT 1 FROM milestone_submissions ms
                    JOIN milestones m ON m.id = ms.milestone_id
                    JOIN contracts c ON c.id = m.contract_id
                    JOIN client_profiles cp ON cp.id = c.client_id
                    WHERE ms.id = document_attachments.entity_id
                      AND cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                )
            )
        )
        WITH CHECK (
            uploader_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )

    op.execute("DROP POLICY IF EXISTS payouts_client_select ON payouts")

    op.drop_column("reviews", "published_at")
    op.drop_column("reviews", "blind_window_ends_at")
    op.alter_column(
        "reviews",
        "is_published",
        existing_type=sa.Boolean(),
        existing_nullable=False,
        server_default=sa.text("true"),
    )

    op.drop_column("disputes", "resolution_split_freelancer_minor")
    op.drop_column("disputes", "resolution_split_client_minor")
    op.drop_column("disputes", "evidence_deadline_at")
    op.drop_column("disputes", "evidence_attachment_ids")
