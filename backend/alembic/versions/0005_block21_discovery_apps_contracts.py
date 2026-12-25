"""block21_discovery_apps_contracts

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-20 10:50:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0005"
down_revision: str | Sequence[str] | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add multi-worker capacity, application availability_note, contract immutability & evidence RLS."""
    # 1. Projects multi-worker capacity & composite discovery index
    op.add_column(
        "projects",
        sa.Column("required_workers", sa.Integer(), nullable=False, server_default=sa.text("1")),
    )
    op.add_column(
        "projects",
        sa.Column("filled_workers", sa.Integer(), nullable=False, server_default=sa.text("0")),
    )
    op.create_check_constraint(
        "required_workers_range",
        "projects",
        "required_workers >= 1 AND required_workers <= 100",
    )
    op.create_check_constraint(
        "filled_workers_lte_required",
        "projects",
        "filled_workers >= 0 AND filled_workers <= required_workers",
    )
    op.create_index(
        "ix_projects_public_discovery_city_pin",
        "projects",
        ["status", "moderation_status", "category_id", "city", "postal_code"],
        unique=False,
        postgresql_where=sa.text("deleted_at IS NULL"),
    )

    # 2. Applications optional availability note (Task A2.1.04)
    op.add_column("applications", sa.Column("availability_note", sa.Text(), nullable=True))

    # 3. Milestone submission evidence attachment tracking
    op.add_column(
        "milestone_submissions",
        sa.Column(
            "evidence_attachment_ids",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )

    # 4. Contracts column-level immutability trigger (Task A2.1.07)
    op.execute(
        """
        CREATE OR REPLACE FUNCTION prevent_contract_terms_mutation()
        RETURNS TRIGGER AS $$
        BEGIN
            IF TG_OP = 'DELETE' THEN
                RAISE EXCEPTION 'contracts records are immutable and cannot be deleted'
                    USING ERRCODE = '42501';
            END IF;
            IF OLD.contract_number IS DISTINCT FROM NEW.contract_number
               OR OLD.project_id IS DISTINCT FROM NEW.project_id
               OR OLD.assignment_id IS DISTINCT FROM NEW.assignment_id
               OR OLD.client_id IS DISTINCT FROM NEW.client_id
               OR OLD.freelancer_id IS DISTINCT FROM NEW.freelancer_id
               OR OLD.title IS DISTINCT FROM NEW.title
               OR OLD.terms_snapshot IS DISTINCT FROM NEW.terms_snapshot
               OR OLD.total_amount_minor IS DISTINCT FROM NEW.total_amount_minor
               OR OLD.currency_code IS DISTINCT FROM NEW.currency_code
               OR OLD.platform_fee_bps IS DISTINCT FROM NEW.platform_fee_bps
               OR OLD.created_at IS DISTINCT FROM NEW.created_at THEN
                RAISE EXCEPTION 'contract commercial terms and snapshots are immutable'
                    USING ERRCODE = '42501';
            END IF;
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        """
    )
    op.execute(
        """
        CREATE TRIGGER trg_contracts_terms_immutable
        BEFORE UPDATE OR DELETE ON contracts
        FOR EACH ROW
        EXECUTE FUNCTION prevent_contract_terms_mutation();
        """
    )

    # 5. Extend document_attachments_access_policy for authorized clean milestone evidence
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

    # 6. Allow authenticated workflow actors to insert cross-party notifications
    # while keeping SELECT/UPDATE/DELETE strictly scoped to the recipient user_id.
    op.execute("DROP POLICY IF EXISTS notifications_owner_policy ON notifications")
    op.execute(
        """
        CREATE POLICY notifications_owner_select ON notifications FOR SELECT
        USING (
            user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )
    op.execute(
        """
        CREATE POLICY notifications_owner_update ON notifications FOR UPDATE
        USING (
            user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        )
        WITH CHECK (
            user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )
    op.execute(
        """
        CREATE POLICY notifications_owner_delete ON notifications FOR DELETE
        USING (
            user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )
    op.execute(
        """
        CREATE POLICY notifications_workflow_insert ON notifications FOR INSERT
        WITH CHECK (
            NULLIF(current_setting('app.current_user_id', true), '') IS NOT NULL
            OR current_setting('app.current_user_role', true)
               IN ('admin', 'auth_system', 'payment_webhook')
        );
        """
    )
    op.execute(
        """
        CREATE OR REPLACE FUNCTION fn_user_display_name(p_user_id UUID)
        RETURNS TEXT AS $$
            SELECT full_name FROM users WHERE id = p_user_id;
        $$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;
        """
    )
    op.execute("GRANT EXECUTE ON FUNCTION fn_user_display_name(UUID) TO vorksy_app_rw")
    op.execute(
        """
        CREATE OR REPLACE FUNCTION fn_is_project_worker_or_applicant(p_project_id UUID, p_user_id UUID)
        RETURNS BOOLEAN AS $$
            SELECT EXISTS (
                SELECT 1
                FROM assignments a
                JOIN freelancer_profiles fp ON fp.id = a.freelancer_id
                WHERE a.project_id = p_project_id
                  AND fp.user_id = p_user_id
            )
            OR EXISTS (
                SELECT 1
                FROM applications app
                JOIN freelancer_profiles fp ON fp.id = app.freelancer_id
                WHERE app.project_id = p_project_id
                  AND fp.user_id = p_user_id
            );
        $$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;
        """
    )
    op.execute(
        "GRANT EXECUTE ON FUNCTION fn_is_project_worker_or_applicant(UUID, UUID) TO vorksy_app_rw"
    )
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
    op.execute(
        """
        CREATE OR REPLACE FUNCTION fn_authorized_client_contact(
            p_client_profile_id UUID,
            p_project_id UUID
        )
        RETURNS TABLE(email TEXT, phone_e164 TEXT) AS $$
            WITH viewer AS (
                SELECT
                    NULLIF(current_setting('app.current_user_id', true), '')::uuid AS uid,
                    current_setting('app.current_user_role', true) AS urole
            ),
            authorized AS (
                SELECT cp.user_id, cp.share_phone_on_apply
                FROM client_profiles cp, viewer v
                WHERE cp.id = p_client_profile_id
                  AND (
                      cp.user_id = v.uid
                      OR v.urole = 'admin'
                      OR EXISTS (
                          SELECT 1
                          FROM freelancer_profiles fp
                          JOIN applications a ON a.freelancer_id = fp.id
                          WHERE fp.user_id = v.uid
                            AND a.project_id = p_project_id
                            AND a.status IN ('submitted', 'shortlisted', 'accepted')
                      )
                      OR EXISTS (
                          SELECT 1
                          FROM freelancer_profiles fp
                          JOIN assignments asn ON asn.freelancer_id = fp.id
                          WHERE fp.user_id = v.uid
                            AND asn.project_id = p_project_id
                            AND asn.status IN ('offered', 'accepted', 'active', 'completed')
                      )
                      OR EXISTS (
                          SELECT 1
                          FROM contact_access_requests car
                          WHERE car.requester_user_id = v.uid
                            AND car.target_user_id = cp.user_id
                            AND car.status = 'approved'
                            AND (car.expires_at IS NULL OR car.expires_at > NOW())
                      )
                  )
            )
            SELECT
                CASE
                    WHEN v.uid = a.user_id OR v.urole = 'admin' OR EXISTS (
                        SELECT 1 FROM contact_access_requests car
                        WHERE car.requester_user_id = v.uid
                          AND car.target_user_id = a.user_id
                          AND car.status = 'approved'
                          AND (car.expires_at IS NULL OR car.expires_at > NOW())
                    ) THEN u.email::text
                    ELSE NULL
                END AS email,
                CASE
                    WHEN a.share_phone_on_apply OR v.uid = a.user_id OR v.urole = 'admin' OR EXISTS (
                        SELECT 1 FROM contact_access_requests car
                        WHERE car.requester_user_id = v.uid
                          AND car.target_user_id = a.user_id
                          AND car.status = 'approved'
                          AND (car.expires_at IS NULL OR car.expires_at > NOW())
                    ) THEN u.phone_e164::text
                    ELSE NULL
                END AS phone_e164
            FROM authorized a
            JOIN users u ON u.id = a.user_id
            CROSS JOIN viewer v;
        $$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;
        """
    )
    op.execute(
        "GRANT EXECUTE ON FUNCTION fn_authorized_client_contact(UUID, UUID) TO vorksy_app_rw"
    )


def downgrade() -> None:
    """Revert Block 2.1 schema extensions."""
    op.execute("DROP FUNCTION IF EXISTS fn_authorized_client_contact(UUID, UUID)")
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
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )
    op.execute("DROP FUNCTION IF EXISTS fn_is_project_worker_or_applicant(UUID, UUID)")
    op.execute("DROP FUNCTION IF EXISTS fn_user_display_name(UUID)")
    op.execute("DROP POLICY IF EXISTS notifications_workflow_insert ON notifications")
    op.execute("DROP POLICY IF EXISTS notifications_owner_delete ON notifications")
    op.execute("DROP POLICY IF EXISTS notifications_owner_update ON notifications")
    op.execute("DROP POLICY IF EXISTS notifications_owner_select ON notifications")
    op.execute("DROP POLICY IF EXISTS notifications_owner_policy ON notifications")
    op.execute(
        """
        CREATE POLICY notifications_owner_policy ON notifications
        USING (
            user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )
    op.execute("DROP POLICY IF EXISTS document_attachments_access_policy ON document_attachments")
    op.execute(
        """
        CREATE POLICY document_attachments_access_policy ON document_attachments
        USING (
            (is_public = true AND scan_status = 'clean' AND deleted_at IS NULL)
            OR uploader_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        )
        WITH CHECK (
            uploader_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )

    op.execute("DROP TRIGGER IF EXISTS trg_contracts_terms_immutable ON contracts")
    op.execute("DROP FUNCTION IF EXISTS prevent_contract_terms_mutation()")

    op.drop_column("milestone_submissions", "evidence_attachment_ids")
    op.drop_column("applications", "availability_note")

    op.drop_index("ix_projects_public_discovery_city_pin", table_name="projects")
    op.drop_constraint("filled_workers_lte_required", "projects", type_="check")
    op.drop_constraint("required_workers_range", "projects", type_="check")
    op.drop_column("projects", "filled_workers")
    op.drop_column("projects", "required_workers")
