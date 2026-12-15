"""security_indexes_rls

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-15 16:22:00.000000
"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0002"
down_revision: str | Sequence[str] | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

IMMUTABLE_AUDIT_TABLES = (
    "audit_logs",
    "transactions_ledger",
    "contact_access_logs",
    "security_events",
)

RLS_ENABLED_TABLES = (
    "users",
    "user_sessions",
    "password_history",
    "otp_verifications",
    "security_events",
    "audit_logs",
    "client_profiles",
    "freelancer_profiles",
    "projects",
    "applications",
    "assignments",
    "document_attachments",
    "contracts",
    "milestones",
    "milestone_submissions",
    "disputes",
    "payments",
    "payouts",
    "transactions_ledger",
    "refunds",
    "notifications",
    "contact_access_requests",
    "contact_access_logs",
)


def upgrade() -> None:
    """Apply security privileges, immutability triggers, RLS policies, and discovery indexes."""
    # 1. Composite partial discovery & security indexes
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_projects_public_approved_created
        ON projects (published_at DESC)
        WHERE status = 'open' AND moderation_status = 'approved' AND deleted_at IS NULL
        """
    )
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_freelancer_profiles_discoverable
        ON freelancer_profiles (avg_rating DESC, completed_contracts_count DESC)
        WHERE availability_status <> 'unavailable'
        """
    )
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_otp_verifications_active
        ON otp_verifications (target_identifier, purpose, expires_at DESC)
        WHERE consumed_at IS NULL
        """
    )
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_user_sessions_active
        ON user_sessions (user_id, expires_at)
        WHERE revoked_at IS NULL
        """
    )
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_document_attachments_clean_entity
        ON document_attachments (entity_type, entity_id)
        WHERE scan_status = 'clean' AND deleted_at IS NULL
        """
    )

    # 2. Immutability protection trigger for append-only audit and ledger tables
    op.execute(
        """
        CREATE OR REPLACE FUNCTION prevent_immutable_record_mutation()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        BEGIN
            RAISE EXCEPTION 'Table % is immutable; % operations are prohibited',
                TG_TABLE_NAME, TG_OP;
        END;
        $$;
        """
    )
    for table_name in IMMUTABLE_AUDIT_TABLES:
        op.execute(
            f"""
            CREATE TRIGGER trg_{table_name}_immutable
            BEFORE UPDATE OR DELETE ON {table_name}
            FOR EACH ROW
            EXECUTE FUNCTION prevent_immutable_record_mutation();
            """
        )

    op.execute(
        """
        CREATE TRIGGER trg_password_history_no_update
        BEFORE UPDATE ON password_history
        FOR EACH ROW
        EXECUTE FUNCTION prevent_immutable_record_mutation();
        """
    )

    # 3. Least-privilege runtime role grants (when vorksy_app_rw exists)
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vorksy_app_rw') THEN
                REVOKE ALL ON SCHEMA public FROM PUBLIC;
                GRANT USAGE ON SCHEMA public TO vorksy_app_rw;
                GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
                    users, user_sessions, otp_verifications, admin_roles, admin_permissions,
                    user_admin_roles, admin_role_permissions, project_moderation_actions,
                    client_profiles, freelancer_profiles, skills, freelancer_skills,
                    freelancer_portfolio_items, freelancer_service_locations, categories,
                    projects, applications, assignments, document_attachments, contracts,
                    milestones, milestone_submissions, reviews, disputes, payments, payouts,
                    payment_gateway_events, refunds, notifications, contact_access_requests
                TO vorksy_app_rw;
                REVOKE ALL ON TABLE
                    audit_logs, transactions_ledger, contact_access_logs,
                    security_events, password_history
                FROM vorksy_app_rw;
                GRANT SELECT, INSERT ON TABLE
                    audit_logs, transactions_ledger, contact_access_logs,
                    security_events, password_history
                TO vorksy_app_rw;
                GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO vorksy_app_rw;
                GRANT EXECUTE ON FUNCTION prevent_immutable_record_mutation() TO vorksy_app_rw;
            END IF;
        END
        $$;
        """
    )

    # 4. Enable Row-Level Security across sensitive tables
    for table_name in RLS_ENABLED_TABLES:
        op.execute(f"ALTER TABLE {table_name} ENABLE ROW LEVEL SECURITY")

    # Helper expressions rely on transaction-scoped settings:
    # app.current_user_id (UUID text) and app.current_user_role ('client'|'freelancer'|'admin'|'auth_system'|'payment_webhook')
    op.execute(
        """
        CREATE POLICY users_isolation_select ON users FOR SELECT
        USING (
            id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) IN ('admin', 'auth_system')
        );
        """
    )
    op.execute(
        """
        CREATE POLICY users_isolation_insert ON users FOR INSERT
        WITH CHECK (
            current_setting('app.current_user_role', true) IN ('admin', 'auth_system')
        );
        """
    )
    op.execute(
        """
        CREATE POLICY users_isolation_update ON users FOR UPDATE
        USING (
            id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) IN ('admin', 'auth_system')
        )
        WITH CHECK (
            id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) IN ('admin', 'auth_system')
        );
        """
    )

    for tbl in ("user_sessions", "otp_verifications", "notifications"):
        op.execute(
            f"""
            CREATE POLICY {tbl}_owner_policy ON {tbl}
            USING (
                user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                OR current_setting('app.current_user_role', true) IN ('admin', 'auth_system')
            )
            WITH CHECK (
                user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                OR current_setting('app.current_user_role', true) IN ('admin', 'auth_system')
            );
            """
        )

    for tbl in ("password_history", "security_events"):
        op.execute(
            f"""
            CREATE POLICY {tbl}_select_policy ON {tbl} FOR SELECT
            USING (
                user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                OR current_setting('app.current_user_role', true) IN ('admin', 'auth_system')
            );
            """
        )
        op.execute(
            f"""
            CREATE POLICY {tbl}_insert_policy ON {tbl} FOR INSERT
            WITH CHECK (
                user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                OR current_setting('app.current_user_role', true) IN ('admin', 'auth_system')
            );
            """
        )

    op.execute(
        """
        CREATE POLICY audit_logs_admin_select ON audit_logs FOR SELECT
        USING (current_setting('app.current_user_role', true) = 'admin');
        """
    )
    op.execute(
        """
        CREATE POLICY audit_logs_append_insert ON audit_logs FOR INSERT
        WITH CHECK (
            actor_user_id IS NULL
            OR actor_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) IN ('admin', 'auth_system')
        );
        """
    )

    for tbl in ("client_profiles", "freelancer_profiles"):
        op.execute(f"CREATE POLICY {tbl}_public_select ON {tbl} FOR SELECT USING (true);")
        op.execute(
            f"""
            CREATE POLICY {tbl}_owner_write ON {tbl} FOR ALL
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
    op.execute(
        """
        CREATE POLICY projects_write_policy ON projects FOR ALL
        USING (
            EXISTS (
                SELECT 1 FROM client_profiles cp
                WHERE cp.id = projects.client_id
                  AND cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR current_setting('app.current_user_role', true) = 'admin'
        )
        WITH CHECK (
            EXISTS (
                SELECT 1 FROM client_profiles cp
                WHERE cp.id = projects.client_id
                  AND cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )

    op.execute(
        """
        CREATE POLICY applications_party_policy ON applications
        USING (
            EXISTS (
                SELECT 1 FROM freelancer_profiles fp
                WHERE fp.id = applications.freelancer_id
                  AND fp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR EXISTS (
                SELECT 1 FROM projects p
                JOIN client_profiles cp ON cp.id = p.client_id
                WHERE p.id = applications.project_id
                  AND cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR current_setting('app.current_user_role', true) = 'admin'
        )
        WITH CHECK (
            EXISTS (
                SELECT 1 FROM freelancer_profiles fp
                WHERE fp.id = applications.freelancer_id
                  AND fp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR EXISTS (
                SELECT 1 FROM projects p
                JOIN client_profiles cp ON cp.id = p.client_id
                WHERE p.id = applications.project_id
                  AND cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )

    op.execute(
        """
        CREATE POLICY assignments_party_policy ON assignments
        USING (
            EXISTS (
                SELECT 1 FROM freelancer_profiles fp
                WHERE fp.id = assignments.freelancer_id
                  AND fp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR EXISTS (
                SELECT 1 FROM projects p
                JOIN client_profiles cp ON cp.id = p.client_id
                WHERE p.id = assignments.project_id
                  AND cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )

    op.execute(
        """
        CREATE POLICY contracts_party_policy ON contracts
        USING (
            EXISTS (
                SELECT 1 FROM client_profiles cp
                WHERE cp.id = contracts.client_id
                  AND cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR EXISTS (
                SELECT 1 FROM freelancer_profiles fp
                WHERE fp.id = contracts.freelancer_id
                  AND fp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )

    op.execute(
        """
        CREATE POLICY milestones_party_policy ON milestones
        USING (
            EXISTS (
                SELECT 1 FROM contracts c
                LEFT JOIN client_profiles cp ON cp.id = c.client_id
                LEFT JOIN freelancer_profiles fp ON fp.id = c.freelancer_id
                WHERE c.id = milestones.contract_id
                  AND (
                      cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                      OR fp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                  )
            )
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )

    op.execute(
        """
        CREATE POLICY milestone_submissions_party_policy ON milestone_submissions
        USING (
            EXISTS (
                SELECT 1 FROM milestones m
                JOIN contracts c ON c.id = m.contract_id
                LEFT JOIN client_profiles cp ON cp.id = c.client_id
                LEFT JOIN freelancer_profiles fp ON fp.id = c.freelancer_id
                WHERE m.id = milestone_submissions.milestone_id
                  AND (
                      cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                      OR fp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                  )
            )
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )

    op.execute(
        """
        CREATE POLICY disputes_party_policy ON disputes
        USING (
            EXISTS (
                SELECT 1 FROM contracts c
                LEFT JOIN client_profiles cp ON cp.id = c.client_id
                LEFT JOIN freelancer_profiles fp ON fp.id = c.freelancer_id
                WHERE c.id = disputes.contract_id
                  AND (
                      cp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                      OR fp.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
                  )
            )
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )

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

    op.execute(
        """
        CREATE POLICY transactions_ledger_select_policy ON transactions_ledger FOR SELECT
        USING (
            owner_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )
    op.execute(
        """
        CREATE POLICY transactions_ledger_insert_policy ON transactions_ledger FOR INSERT
        WITH CHECK (
            current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        );
        """
    )

    op.execute(
        """
        CREATE POLICY contact_access_requests_party_policy ON contact_access_requests
        USING (
            requester_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR target_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        )
        WITH CHECK (
            requester_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR target_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )

    op.execute(
        """
        CREATE POLICY contact_access_logs_select_policy ON contact_access_logs FOR SELECT
        USING (
            subject_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR viewer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )
    op.execute(
        """
        CREATE POLICY contact_access_logs_insert_policy ON contact_access_logs FOR INSERT
        WITH CHECK (
            viewer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            OR current_setting('app.current_user_role', true) = 'admin'
        );
        """
    )


def downgrade() -> None:
    """Revert RLS policies, role grants, immutability triggers, and partial indexes."""
    policy_drops = [
        ("contact_access_logs", "contact_access_logs_insert_policy"),
        ("contact_access_logs", "contact_access_logs_select_policy"),
        ("contact_access_requests", "contact_access_requests_party_policy"),
        ("transactions_ledger", "transactions_ledger_insert_policy"),
        ("transactions_ledger", "transactions_ledger_select_policy"),
        ("refunds", "refunds_party_policy"),
        ("payouts", "payouts_party_policy"),
        ("payments", "payments_party_policy"),
        ("document_attachments", "document_attachments_access_policy"),
        ("disputes", "disputes_party_policy"),
        ("milestone_submissions", "milestone_submissions_party_policy"),
        ("milestones", "milestones_party_policy"),
        ("contracts", "contracts_party_policy"),
        ("assignments", "assignments_party_policy"),
        ("applications", "applications_party_policy"),
        ("projects", "projects_write_policy"),
        ("projects", "projects_select_policy"),
        ("freelancer_profiles", "freelancer_profiles_owner_write"),
        ("freelancer_profiles", "freelancer_profiles_public_select"),
        ("client_profiles", "client_profiles_owner_write"),
        ("client_profiles", "client_profiles_public_select"),
        ("audit_logs", "audit_logs_append_insert"),
        ("audit_logs", "audit_logs_admin_select"),
        ("security_events", "security_events_insert_policy"),
        ("security_events", "security_events_select_policy"),
        ("password_history", "password_history_insert_policy"),
        ("password_history", "password_history_select_policy"),
        ("notifications", "notifications_owner_policy"),
        ("otp_verifications", "otp_verifications_owner_policy"),
        ("user_sessions", "user_sessions_owner_policy"),
        ("users", "users_isolation_update"),
        ("users", "users_isolation_insert"),
        ("users", "users_isolation_select"),
    ]
    for table_name, policy_name in policy_drops:
        op.execute(f"DROP POLICY IF EXISTS {policy_name} ON {table_name}")

    for table_name in RLS_ENABLED_TABLES:
        op.execute(f"ALTER TABLE {table_name} DISABLE ROW LEVEL SECURITY")

    op.execute("DROP TRIGGER IF EXISTS trg_password_history_no_update ON password_history")
    for table_name in IMMUTABLE_AUDIT_TABLES:
        op.execute(f"DROP TRIGGER IF EXISTS trg_{table_name}_immutable ON {table_name}")
    op.execute("DROP FUNCTION IF EXISTS prevent_immutable_record_mutation()")

    op.execute("DROP INDEX IF EXISTS ix_document_attachments_clean_entity")
    op.execute("DROP INDEX IF EXISTS ix_user_sessions_active")
    op.execute("DROP INDEX IF EXISTS ix_otp_verifications_active")
    op.execute("DROP INDEX IF EXISTS ix_freelancer_profiles_discoverable")
    op.execute("DROP INDEX IF EXISTS ix_projects_public_approved_created")
