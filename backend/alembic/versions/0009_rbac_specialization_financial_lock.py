"""rbac_specialization_financial_lock

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-25 19:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0009"
down_revision: str | Sequence[str] | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add immutable worker specialization and enforce strict Admin-only financial RLS."""
    op.add_column(
        "freelancer_profiles",
        sa.Column("worker_specialization", sa.String(length=32), nullable=True),
    )
    op.add_column(
        "freelancer_profiles",
        sa.Column(
            "specialization_locked",
            sa.Boolean(),
            server_default=sa.text("true"),
            nullable=False,
        ),
    )
    op.create_check_constraint(
        "worker_specialization_valid",
        "freelancer_profiles",
        "worker_specialization IS NULL OR worker_specialization IN ('electrical','media_production','it_solutions')",
    )
    op.create_index(
        "ix_freelancer_profiles_specialization",
        "freelancer_profiles",
        ["worker_specialization"],
        unique=False,
    )

    # Backfill existing freelancer rows linked to one of the three core service verticals.
    op.execute(
        """
        UPDATE freelancer_profiles fp
        SET worker_specialization = CASE c.slug
            WHEN 'electrical' THEN 'electrical'
            WHEN 'media-production' THEN 'media_production'
            WHEN 'it-solutions' THEN 'it_solutions'
            ELSE NULL
        END
        FROM categories c
        WHERE fp.primary_category_id = c.id
          AND c.slug IN ('electrical', 'media-production', 'it-solutions')
          AND fp.worker_specialization IS NULL;
        """
    )

    # Strict Admin-Only Financial RLS Lock: revoke all non-admin/non-webhook row visibility.
    op.execute("DROP POLICY IF EXISTS payouts_client_select ON payouts")
    op.execute("DROP POLICY IF EXISTS payouts_party_policy ON payouts")
    op.execute(
        """
        CREATE POLICY payouts_party_policy ON payouts
        USING (
            current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        )
        WITH CHECK (
            current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        );
        """
    )

    op.execute("DROP POLICY IF EXISTS payments_party_policy ON payments")
    op.execute(
        """
        CREATE POLICY payments_party_policy ON payments
        USING (
            current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        )
        WITH CHECK (
            current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        );
        """
    )

    op.execute("DROP POLICY IF EXISTS refunds_party_policy ON refunds")
    op.execute(
        """
        CREATE POLICY refunds_party_policy ON refunds
        USING (
            current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        )
        WITH CHECK (
            current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        );
        """
    )

    op.execute("DROP POLICY IF EXISTS transactions_ledger_select_policy ON transactions_ledger")
    op.execute(
        """
        CREATE POLICY transactions_ledger_select_policy ON transactions_ledger FOR SELECT
        USING (
            current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )

    # Specialization matching helper for RLS-isolated worker project discovery.
    op.execute(
        """
        CREATE OR REPLACE FUNCTION fn_specialization_matches_category(
            p_spec TEXT,
            p_category_id UUID
        )
        RETURNS BOOLEAN AS $$
            SELECT CASE
                WHEN NULLIF(p_spec, '') IS NULL THEN true
                ELSE EXISTS (
                    SELECT 1
                    FROM categories c
                    WHERE c.id = p_category_id
                      AND (
                          (p_spec = 'electrical' AND c.slug = 'electrical')
                          OR (p_spec = 'media_production' AND c.slug = 'media-production')
                          OR (p_spec = 'it_solutions' AND c.slug = 'it-solutions')
                      )
                )
            END;
        $$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;
        """
    )
    op.execute(
        "GRANT EXECUTE ON FUNCTION fn_specialization_matches_category(TEXT, UUID) TO vorksy_app_rw"
    )

    op.execute("DROP POLICY IF EXISTS projects_select_policy ON projects")
    op.execute(
        """
        CREATE POLICY projects_select_policy ON projects FOR SELECT
        USING (
            (
                status = 'open'
                AND moderation_status = 'approved'
                AND deleted_at IS NULL
                AND (
                    current_setting('app.current_user_role', true) <> 'freelancer'
                    OR fn_specialization_matches_category(
                        current_setting('app.current_worker_specialization', true),
                        projects.category_id
                    )
                )
            )
            OR EXISTS (
                SELECT 1 FROM client_profiles cp
                WHERE cp.id = projects.client_id
                  AND cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR (
                deleted_at IS NULL
                AND fn_is_project_worker_or_applicant(
                    projects.id,
                    NULLIF(current_setting('app.current_user_id', true), '')::uuid
                )
            )
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )


def downgrade() -> None:
    """Restore pre-0009 financial RLS policies and drop worker specialization columns."""
    op.execute("DROP POLICY IF EXISTS projects_select_policy ON projects")
    op.execute(
        """
        CREATE POLICY projects_select_policy ON projects FOR SELECT
        USING (
            (status = 'open' AND moderation_status = 'approved' AND deleted_at IS NULL)
            OR EXISTS (
                SELECT 1 FROM client_profiles cp
                WHERE cp.id = projects.client_id
                  AND cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR (
                deleted_at IS NULL
                AND fn_is_project_worker_or_applicant(
                    projects.id,
                    NULLIF(current_setting('app.current_user_id', true), '')::uuid
                )
            )
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )
    op.execute("DROP FUNCTION IF EXISTS fn_specialization_matches_category(TEXT, UUID)")

    op.execute("DROP POLICY IF EXISTS transactions_ledger_select_policy ON transactions_ledger")
    op.execute(
        """
        CREATE POLICY transactions_ledger_select_policy ON transactions_ledger FOR SELECT
        USING (
            owner_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )

    op.execute("DROP POLICY IF EXISTS refunds_party_policy ON refunds")
    op.execute(
        """
        CREATE POLICY refunds_party_policy ON refunds
        USING (
            initiated_by_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR EXISTS (
                SELECT 1 FROM payments p
                WHERE p.id = refunds.payment_id
                  AND p.payer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        );
        """
    )

    op.execute("DROP POLICY IF EXISTS payments_party_policy ON payments")
    op.execute(
        """
        CREATE POLICY payments_party_policy ON payments
        USING (
            payer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR EXISTS (
                SELECT 1 FROM contracts c
                JOIN freelancer_profiles fp ON fp.id = c.freelancer_id
                WHERE c.id = payments.contract_id
                  AND fp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        );
        """
    )

    op.execute("DROP POLICY IF EXISTS payouts_party_policy ON payouts")
    op.execute(
        """
        CREATE POLICY payouts_party_policy ON payouts
        USING (
            EXISTS (
                SELECT 1 FROM freelancer_profiles fp
                WHERE fp.id = payouts.freelancer_id
                  AND fp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        );
        """
    )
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

    op.drop_index("ix_freelancer_profiles_specialization", table_name="freelancer_profiles")
    op.drop_constraint("worker_specialization_valid", "freelancer_profiles", type_="check")
    op.drop_column("freelancer_profiles", "specialization_locked")
    op.drop_column("freelancer_profiles", "worker_specialization")
