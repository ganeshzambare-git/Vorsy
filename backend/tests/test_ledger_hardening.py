"""Double-entry ledger hardening, reversal, immutability, and Admin Ledger API tests."""

import uuid
from collections.abc import AsyncIterator

import fakeredis.aioredis
import pytest
from app.core.config import Settings
from app.core.jwt import generate_rsa_keypair
from app.core.mfa import generate_mfa_encryption_key
from app.db.session import create_engine_from_settings, get_db_session
from app.exceptions import ConflictError, ValidationError
from app.main import create_app
from app.services.ledger_svc import LedgerLineInput, LedgerService
from app.services.seed_service import seed_initial_categories, seed_rbac_roles_and_permissions
from app.services.storage_service import InMemoryObjectStorageBackend
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from tests.test_block22_finance_disputes_reviews import (
    _create_active_user,
    _login_admin_with_step_up,
    _setup_active_contract_with_two_milestones,
)


@pytest.mark.asyncio
async def test_ledger_validation_duplicates_reversals_immutability_and_admin_api() -> None:
    """Verify ledger balancing, duplicate source block, reversals, DB trigger & admin endpoint."""
    base_settings = Settings()
    if not base_settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be configured for ledger hardening tests.")

    priv_pem, pub_pem = generate_rsa_keypair()
    mfa_key = generate_mfa_encryption_key()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-b22-p3",
            "mfa_encryption_key": mfa_key,
            "hibp_enabled": False,
            "redis_required": True,
            "login_ip_limit_count": 100,
            "otp_phone_limit_count": 50,
            "celery_task_always_eager": True,
        }
    )

    engine = create_engine_from_settings(app_settings)
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    fake_redis = fakeredis.aioredis.FakeRedis(decode_responses=True)
    storage = InMemoryObjectStorageBackend()

    app = create_app(custom_settings=app_settings)
    app.state.db_engine = engine
    app.state.redis_client = fake_redis
    app.state.storage_backend = storage
    app.state.upload_scan_dispatcher = lambda _upload_id: None

    async def _override_db() -> AsyncIterator[AsyncSession]:
        async with factory() as sess:
            try:
                yield sess
            except Exception:
                await sess.rollback()
                raise

    app.dependency_overrides[get_db_session] = _override_db

    async with factory() as sess:
        await seed_rbac_roles_and_permissions(sess)
        await seed_initial_categories(sess)

    ledger_svc = LedgerService()
    created_ids: list[uuid.UUID] = []
    try:
        # 1. Pure ledger service validation (reject <2 lines, unbalanced, cross-currency, float)
        async with factory() as sess:
            with pytest.raises(ValidationError) as exc_min:
                await ledger_svc.record_balanced_group(
                    sess,
                    entries=[
                        LedgerLineInput(
                            account_scope="client_funding",
                            direction="debit",
                            amount_minor=1000,
                            description="Single unbalanced line",
                        )
                    ],
                )
            assert exc_min.value.code == "LEDGER_MIN_ENTRIES"

            with pytest.raises(ValidationError) as exc_unbal:
                await ledger_svc.record_balanced_group(
                    sess,
                    entries=[
                        LedgerLineInput(
                            account_scope="client_funding",
                            direction="debit",
                            amount_minor=1000,
                            description="Debit 1000",
                        ),
                        LedgerLineInput(
                            account_scope="platform_escrow",
                            direction="credit",
                            amount_minor=900,
                            description="Credit 900",
                        ),
                    ],
                )
            assert exc_unbal.value.code == "LEDGER_UNBALANCED"

            with pytest.raises(ValidationError) as exc_curr:
                await ledger_svc.record_balanced_group(
                    sess,
                    entries=[
                        LedgerLineInput(
                            account_scope="client_funding",
                            direction="debit",
                            amount_minor=1000,
                            currency_code="INR",
                            description="INR debit",
                        ),
                        LedgerLineInput(
                            account_scope="platform_escrow",
                            direction="credit",
                            amount_minor=1000,
                            currency_code="USD",
                            description="USD credit mismatch",
                        ),
                    ],
                )
            assert exc_curr.value.code == "LEDGER_UNBALANCED"

            with pytest.raises(ValidationError) as exc_amt:
                await ledger_svc.record_balanced_group(
                    sess,
                    entries=[
                        LedgerLineInput(
                            account_scope="client_funding",
                            direction="debit",
                            amount_minor=100.5,  # type: ignore[arg-type]
                            description="Float rejected",
                        ),
                        LedgerLineInput(
                            account_scope="platform_escrow",
                            direction="credit",
                            amount_minor=100,
                            description="Int",
                        ),
                    ],
                )
            assert exc_amt.value.code == "INVALID_AMOUNT"
            await sess.rollback()

        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://testserver",
        ) as client:
            _proj_id, _ctr_id, ms_ids, c_headers, f_headers, rev_headers, fin_headers = (
                await _setup_active_contract_with_two_milestones(
                    client, factory, app_settings, created_ids
                )
            )
            # Also ensure audit:read_finance role can query ledger, project reviewer cannot
            aud_headers = await _login_admin_with_step_up(
                client, factory, app_settings, created_ids, role_code="finance_manager"
            )
            _, client2_email = await _create_active_user(
                factory, account_type="client", created_ids=created_ids
            )
            del client2_email

            # Create & capture payment 1 cleanly via Finance Admin
            ord1 = (
                await client.post(
                    "/api/v1/payments/orders",
                    headers={**fin_headers, "Idempotency-Key": f"ldg-{uuid.uuid4()}"},
                    json={"milestone_id": ms_ids[0], "provider": "razorpay"},
                )
            ).json()
            from app.integrations.payments import RazorpayAdapter

            rzp = RazorpayAdapter(app_settings)
            sig1 = rzp.sign_checkout_payload(
                order_id=ord1["gateway_order_id"], payment_id="pay_ldg_01"
            )
            cap = await client.post(
                "/api/v1/payments/verify",
                headers=fin_headers,
                json={
                    "gateway_order_id": ord1["gateway_order_id"],
                    "gateway_payment_id": "pay_ldg_01",
                    "gateway_signature": sig1,
                },
            )
            assert cap.status_code == 200

            # 2. RBAC enforcement on GET /api/v1/admin/ledger
            assert (await client.get("/api/v1/admin/ledger", headers=c_headers)).status_code == 403
            assert (await client.get("/api/v1/admin/ledger", headers=f_headers)).status_code == 403
            assert (
                await client.get("/api/v1/admin/ledger", headers=rev_headers)
            ).status_code == 403

            ldg_resp = await client.get(
                f"/api/v1/admin/ledger?payment_id={ord1['payment_id']}&page_size=10",
                headers=fin_headers,
            )
            assert ldg_resp.status_code == 200, ldg_resp.text
            ldg_body = ldg_resp.json()
            assert ldg_body["ledger_balanced"] is True
            assert ldg_body["total"] == 4
            assert len(ldg_body["items"]) == 4
            first_group_id = uuid.UUID(ldg_body["items"][0]["entry_group_id"])
            first_entry_id = uuid.UUID(ldg_body["items"][0]["id"])

            # 3. Duplicate source posting guard & compensating reversal inside isolated tx
            async with factory() as sess:
                await sess.execute(text("SET LOCAL app.current_user_role = 'payment_webhook'"))
                with pytest.raises(ConflictError) as exc_dup:
                    await ledger_svc.record_balanced_group(
                        sess,
                        entries=[
                            LedgerLineInput(
                                account_scope="client_funding",
                                direction="debit",
                                amount_minor=1_000_000,
                                payment_id=uuid.UUID(ord1["payment_id"]),
                                description="Duplicate source",
                            ),
                            LedgerLineInput(
                                account_scope="platform_escrow",
                                direction="credit",
                                amount_minor=1_000_000,
                                payment_id=uuid.UUID(ord1["payment_id"]),
                                description="Duplicate source",
                            ),
                        ],
                        prevent_duplicate_source=True,
                    )
                assert exc_dup.value.code == "DUPLICATE_LEDGER_SOURCE"

                # Compensating reversal flips debits <-> credits cleanly without UPDATE
                await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
                rev_group = await ledger_svc.record_reversal_group(
                    sess,
                    original_entry_group_id=first_group_id,
                    reason="Test reversal probe",
                )
                assert rev_group != first_group_id

                # Immutable trigger still blocks UPDATE and DELETE on transactions_ledger
                savepoint = await sess.begin_nested()
                with pytest.raises(DBAPIError):
                    await sess.execute(
                        text("UPDATE transactions_ledger SET amount_minor = 1 WHERE id = :id"),
                        {"id": str(first_entry_id)},
                    )
                await savepoint.rollback()

                savepoint2 = await sess.begin_nested()
                with pytest.raises(DBAPIError):
                    await sess.execute(
                        text("DELETE FROM transactions_ledger WHERE id = :id"),
                        {"id": str(first_entry_id)},
                    )
                await savepoint2.rollback()
                await sess.rollback()

            # Auditor read still works
            aud_resp = await client.get("/api/v1/admin/ledger", headers=aud_headers)
            assert aud_resp.status_code == 200
    finally:
        await fake_redis.aclose()
        await engine.dispose()
        if created_ids and base_settings.test_migration_database_url:
            mig_engine = create_engine_from_settings(
                base_settings.model_copy(
                    update={"database_url": base_settings.test_migration_database_url}
                )
            )
            async with mig_engine.begin() as conn:
                for uid in created_ids:
                    for stmt in (
                        "DELETE FROM notifications WHERE user_id = :u",
                        "DELETE FROM user_admin_roles WHERE user_id = :u",
                        "DELETE FROM user_sessions WHERE user_id = :u",
                        "DELETE FROM password_history WHERE user_id = :u",
                        "UPDATE projects SET status = 'cancelled', deleted_at = now() "
                        "WHERE client_id IN "
                        "(SELECT id FROM client_profiles WHERE user_id = :u)",
                        "UPDATE users SET status = 'deactivated', deleted_at = now() WHERE id = :u",
                    ):
                        await conn.execute(text(stmt), {"u": str(uid)})
            await mig_engine.dispose()
