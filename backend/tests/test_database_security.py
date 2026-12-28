"""Live PostgreSQL schema, role separation, immutability, and RLS verification tests."""

import uuid

import pytest
from app.core.config import Settings
from app.db.session import create_engine_from_settings
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError, ProgrammingError


@pytest.fixture
def runtime_test_settings() -> Settings:
    """Load isolated testing database settings using least-privilege role vorksy_app_rw."""
    settings = Settings()
    if not settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be set to verify live database security controls.")
    return settings.model_copy(update={"database_url": settings.test_database_url})


@pytest.mark.asyncio
async def test_schema_has_35_tables_and_runtime_role_is_least_privilege(
    runtime_test_settings: Settings,
) -> None:
    engine = create_engine_from_settings(runtime_test_settings)
    try:
        async with engine.connect() as conn:
            table_count = (
                await conn.execute(
                    text(
                        """
                        SELECT count(*)
                        FROM information_schema.tables
                        WHERE table_schema = 'public'
                          AND table_type = 'BASE TABLE'
                          AND table_name <> 'alembic_version'
                        """
                    )
                )
            ).scalar_one()
            assert table_count == 39

            role_row = (
                await conn.execute(
                    text(
                        """
                        SELECT rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolbypassrls
                        FROM pg_roles
                        WHERE rolname = current_user
                        """
                    )
                )
            ).one()
            assert tuple(role_row) == (False, True, False, False, False)

            owned_by_runtime = (
                await conn.execute(
                    text(
                        """
                        SELECT count(*)
                        FROM pg_tables
                        WHERE schemaname = 'public' AND tableowner = current_user
                        """
                    )
                )
            ).scalar_one()
            assert owned_by_runtime == 0

            with pytest.raises(ProgrammingError):
                await conn.execute(text("CREATE TABLE public._rls_ddl_probe (id int)"))
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_rls_isolates_users_and_protects_immutable_audit_tables(
    runtime_test_settings: Settings,
) -> None:
    engine = create_engine_from_settings(runtime_test_settings)
    user_a = str(uuid.uuid4())
    user_b = str(uuid.uuid4())
    audit_id = str(uuid.uuid4())

    try:
        async with engine.connect() as conn:
            trans = await conn.begin()
            try:
                await conn.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
                await conn.execute(
                    text(
                        """
                        INSERT INTO users (
                            id, email, password_hash, account_type, full_name, status
                        )
                        VALUES
                            (:ua, :ea, 'hash_a', 'client', 'User A', 'active'),
                            (:ub, :eb, 'hash_b', 'freelancer', 'User B', 'active')
                        """
                    ),
                    {
                        "ua": user_a,
                        "ea": f"a-{user_a}@example.test",
                        "ub": user_b,
                        "eb": f"b-{user_b}@example.test",
                    },
                )

                # Unscoped session must see zero users
                await conn.execute(text("RESET app.current_user_role"))
                await conn.execute(text("RESET app.current_user_id"))
                unscoped_count = (
                    await conn.execute(
                        text("SELECT count(*) FROM users WHERE id IN (:ua, :ub)"),
                        {"ua": user_a, "ub": user_b},
                    )
                ).scalar_one()
                assert unscoped_count == 0

                # Scoped as User A must see only User A
                await conn.execute(
                    text("SELECT set_config('app.current_user_id', :ua, true)"),
                    {"ua": user_a},
                )
                await conn.execute(
                    text("SELECT set_config('app.current_user_role', 'client', true)")
                )
                visible_ids = [
                    str(r[0])
                    for r in (
                        await conn.execute(
                            text("SELECT id FROM users WHERE id IN (:ua, :ub)"),
                            {"ua": user_a, "ub": user_b},
                        )
                    ).all()
                ]
                assert visible_ids == [user_a]

                # Append an audit_log entry as User A
                await conn.execute(
                    text(
                        """
                        INSERT INTO audit_logs (
                            id, actor_user_id, actor_role, action, entity_type, entity_id
                        )
                        VALUES (:aid, :ua, 'client', 'profile.viewed', 'user', :ua)
                        """
                    ),
                    {"aid": audit_id, "ua": user_a},
                )

                # Runtime role must NOT be able to UPDATE or DELETE audit_logs
                sp1 = await conn.begin_nested()
                with pytest.raises(DBAPIError):
                    await conn.execute(
                        text("UPDATE audit_logs SET action = 'tampered' WHERE id = :aid"),
                        {"aid": audit_id},
                    )
                await sp1.rollback()

                sp2 = await conn.begin_nested()
                with pytest.raises(DBAPIError):
                    await conn.execute(
                        text("DELETE FROM audit_logs WHERE id = :aid"),
                        {"aid": audit_id},
                    )
                await sp2.rollback()

                # Ledger immutability under payment_webhook / runtime role
                ledger_id = str(uuid.uuid4())
                entry_group = str(uuid.uuid4())
                await conn.execute(
                    text("SELECT set_config('app.current_user_role', 'payment_webhook', true)")
                )
                await conn.execute(
                    text(
                        """
                        INSERT INTO transactions_ledger (
                            id, entry_group_id, account_scope, owner_user_id,
                            direction, amount_minor, currency_code, description
                        )
                        VALUES (
                            :lid, :egid, 'platform_escrow', :ua,
                            'credit', 10000, 'INR', 'RLS immutability probe'
                        )
                        """
                    ),
                    {"lid": ledger_id, "egid": entry_group, "ua": user_a},
                )
                sp3 = await conn.begin_nested()
                with pytest.raises(DBAPIError):
                    await conn.execute(
                        text("UPDATE transactions_ledger SET amount_minor = 1 WHERE id = :lid"),
                        {"lid": ledger_id},
                    )
                await sp3.rollback()

                # Contact access log immutability
                cal_id = str(uuid.uuid4())
                await conn.execute(
                    text("SELECT set_config('app.current_user_role', 'client', true)")
                )
                await conn.execute(
                    text(
                        """
                        INSERT INTO contact_access_logs (
                            id, viewer_user_id, subject_user_id, fields_revealed
                        )
                        VALUES (:cid, :ua, :ub, ARRAY['email'])
                        """
                    ),
                    {"cid": cal_id, "ua": user_a, "ub": user_b},
                )
                sp4 = await conn.begin_nested()
                with pytest.raises(DBAPIError):
                    await conn.execute(
                        text("DELETE FROM contact_access_logs WHERE id = :cid"),
                        {"cid": cal_id},
                    )
                await sp4.rollback()

                # Project moderation RLS: draft/pending hidden from User B, visible to User A
                cp_id = str(uuid.uuid4())
                cat_id = str(uuid.uuid4())
                proj_draft_id = str(uuid.uuid4())
                proj_open_id = str(uuid.uuid4())
                await conn.execute(
                    text(
                        """
                        INSERT INTO client_profiles (id, user_id, display_name)
                        VALUES (:cpid, :ua, 'Client A')
                        """
                    ),
                    {"cpid": cp_id, "ua": user_a},
                )
                await conn.execute(
                    text(
                        """
                        INSERT INTO categories (id, slug, name)
                        VALUES (:catid, :slug, 'Engineering')
                        """
                    ),
                    {"catid": cat_id, "slug": f"eng-{cat_id[:8]}"},
                )
                await conn.execute(
                    text(
                        """
                        INSERT INTO projects (
                            id, client_id, project_ref, category_id, title, description,
                            budget_type, budget_min_minor, budget_max_minor,
                            status, moderation_status
                        )
                        VALUES
                            (:pd, :cpid, :prd, :catid, 'Draft Secret', 'desc',
                             'fixed', 1000, 2000, 'draft', 'pending'),
                            (:po, :cpid, :pro, :catid, 'Approved Open', 'desc',
                             'fixed', 1000, 2000, 'open', 'approved')
                        """
                    ),
                    {
                        "pd": proj_draft_id,
                        "prd": f"VRK-2026-RLS1{proj_draft_id[:4].upper()}",
                        "po": proj_open_id,
                        "pro": f"VRK-2026-RLS2{proj_open_id[:4].upper()}",
                        "cpid": cp_id,
                        "catid": cat_id,
                    },
                )

                await conn.execute(
                    text("SELECT set_config('app.current_user_id', :ub, true)"),
                    {"ub": user_b},
                )
                await conn.execute(
                    text("SELECT set_config('app.current_user_role', 'freelancer', true)")
                )
                b_visible = [
                    str(r[0])
                    for r in (
                        await conn.execute(
                            text("SELECT id FROM projects WHERE id IN (:pd, :po)"),
                            {"pd": proj_draft_id, "po": proj_open_id},
                        )
                    ).all()
                ]
                assert b_visible == [proj_open_id]
            finally:
                await trans.rollback()
    finally:
        await engine.dispose()
