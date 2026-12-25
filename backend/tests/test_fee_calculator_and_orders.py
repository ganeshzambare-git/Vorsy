"""Unit and integration tests for Decimal Fee Calculator and Dual-Gateway Orders."""

import json
import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from decimal import Decimal

import fakeredis.aioredis
import httpx
import pytest
from app.core.config import Settings
from app.core.jwt import generate_rsa_keypair
from app.core.mfa import generate_mfa_encryption_key
from app.db.session import create_engine_from_settings, get_db_session
from app.exceptions import ValidationError
from app.integrations.payments import CashfreeMarketplaceAdapter, RazorpayAdapter
from app.main import create_app
from app.services.fee_calculator_svc import FeeCalculatorService, parse_major_to_minor
from app.services.seed_service import seed_initial_categories, seed_rbac_roles_and_permissions
from app.services.storage_service import InMemoryObjectStorageBackend
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from tests.test_block22_finance_disputes_reviews import (
    _create_active_user,
    _login,
    _setup_active_contract_with_two_milestones,
)


def test_fee_calculator_effective_dated_rules_and_decimal_precision() -> None:
    """Verify effective-dated rule selection, historical lookup, Decimal precision & tax info."""
    svc = FeeCalculatorService()
    schedule = [
        {
            "rule_id": "VRK-FEE-2025-LEGACY",
            "effective_from": "2025-01-01T00:00:00Z",
            "effective_until": "2026-01-01T00:00:00Z",
            "client_fee_bps": 200,
            "freelancer_fee_bps": 800,
            "gst_on_fee_bps": 1800,
            "tds_withholding_bps": 100,
            "tds_annual_threshold_minor": 3_000_000,
            "currency_code": "INR",
        },
        {
            "rule_id": "VRK-FEE-2026-STD",
            "effective_from": "2026-01-01T00:00:00Z",
            "effective_until": "2027-01-01T00:00:00Z",
            "client_fee_bps": 0,
            "freelancer_fee_bps": 1000,
            "gst_on_fee_bps": 1800,
            "tds_withholding_bps": 100,
            "tds_annual_threshold_minor": 3_000_000,
            "currency_code": "INR",
        },
    ]
    settings = Settings(
        environment="testing",
        fee_rules_schedule_json=json.dumps(schedule),
    )

    # Current 2026 effective rule: Rs 10,000.00 -> 1,000,000 paise
    gross_minor = parse_major_to_minor(Decimal("10000.00"))
    b26 = svc.calculate_breakdown(
        settings=settings,
        gross_amount_minor=gross_minor,
        effective_at=datetime(2026, 6, 15, tzinfo=UTC),
    )
    assert b26.fee_rule_id == "VRK-FEE-2026-STD"
    assert b26.gross_amount_inr == Decimal("10000.00")
    assert b26.client_fee_minor == 0
    assert b26.platform_fee_minor == 100_000
    assert b26.tax_minor == 18_000
    assert b26.net_escrow_minor == 882_000
    assert b26.total_client_charge_minor == 1_000_000
    assert "Informational GST/TDS metadata only" in b26.tds_metadata["disclaimer"]

    # Historical 2025 rule lookup via effective date & explicit rule_id
    b25 = svc.calculate_breakdown(
        settings=settings,
        gross_amount_minor=12_345,  # Rs 123.45 deterministic ROUND_HALF_UP check
        effective_at=datetime(2025, 8, 1, tzinfo=UTC),
    )
    assert b25.fee_rule_id == "VRK-FEE-2025-LEGACY"
    assert b25.client_fee_minor == 247  # 123.45 * 2% = 2.469 -> 2.47
    assert b25.platform_fee_minor == 988  # 123.45 * 8% = 9.876 -> 9.88
    assert b25.tax_minor == 178  # 9.88 * 18% = 1.7784 -> 1.78
    assert b25.net_escrow_minor == 12_345 - 988 - 178

    # Missing historical rule ID fails closed
    with pytest.raises(ValidationError) as exc_missing:
        svc.select_effective_rule(settings, rule_id="VRK-DOES-NOT-EXIST")
    assert exc_missing.value.code == "MISSING_FEE_RULE"

    # Expired window after 2027 fails closed
    with pytest.raises(ValidationError) as exc_exp:
        svc.select_effective_rule(settings, effective_at=datetime(2028, 1, 1, tzinfo=UTC))
    assert exc_exp.value.code == "EXPIRED_OR_MISSING_FEE_RULE"

    # Invalid amounts and float rejection
    with pytest.raises(ValidationError):
        parse_major_to_minor(100.50)  # type: ignore[arg-type]
    with pytest.raises(ValidationError):
        svc.calculate_breakdown(settings=settings, gross_amount_minor=0)
    with pytest.raises(ValidationError):
        svc.calculate_breakdown(
            settings=settings,
            gross_amount_minor=10_000,
            contract_fee_bps_override=-5,
        )


@pytest.mark.asyncio
async def test_payment_order_idempotency_amount_integrity_dual_gateway_and_timeout_reconcile() -> (
    None
):
    """Verify Idempotency-Key header rules, amount checks, Cashfree order, and timeout reconcile."""
    base_settings = Settings()
    if not base_settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be configured for payment order tests.")

    priv_pem, pub_pem = generate_rsa_keypair()
    mfa_key = generate_mfa_encryption_key()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-b22-p1",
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

    created_ids: list[uuid.UUID] = []
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://testserver",
        ) as client:
            _proj_id, _ctr_id, ms_ids, c_headers, f_headers, rev_h, fin_h = (
                await _setup_active_contract_with_two_milestones(
                    client, factory, app_settings, created_ids
                )
            )
            _, other_email = await _create_active_user(
                factory, account_type="client", created_ids=created_ids
            )
            other_headers = await _login(client, email=other_email, password="Vorksy#Day2Fin!2026")

            # 0. Worker, non-owner customer, and non-finance admin blocked from order creation (403)
            assert (
                await client.post(
                    "/api/v1/payments/orders",
                    headers={**f_headers, "Idempotency-Key": f"na-f-{uuid.uuid4()}"},
                    json={"milestone_id": ms_ids[0]},
                )
            ).status_code == 403
            assert (
                await client.post(
                    "/api/v1/payments/orders",
                    headers={**other_headers, "Idempotency-Key": f"na-o-{uuid.uuid4()}"},
                    json={"milestone_id": ms_ids[0]},
                )
            ).status_code in {403, 404}
            assert (
                await client.post(
                    "/api/v1/payments/orders",
                    headers={**rev_h, "Idempotency-Key": f"rev-{uuid.uuid4()}"},
                    json={"milestone_id": ms_ids[0]},
                )
            ).status_code == 403

            # 1. Missing Idempotency-Key header rejected fail-closed
            no_idem = await client.post(
                "/api/v1/payments/orders",
                headers=fin_h,
                json={"milestone_id": ms_ids[0]},
            )
            assert no_idem.status_code == 422

            # 2. Mismatched amount or currency rejected (authoritative milestone only)
            bad_amt = await client.post(
                "/api/v1/payments/orders",
                headers={**fin_h, "Idempotency-Key": f"amt-{uuid.uuid4()}"},
                json={"milestone_id": ms_ids[0], "amount": "500.00", "currency": "INR"},
            )
            assert bad_amt.status_code == 422
            assert bad_amt.json()["error"]["code"] == "AMOUNT_MISMATCH"

            bad_curr = await client.post(
                "/api/v1/payments/orders",
                headers={**fin_h, "Idempotency-Key": f"cur-{uuid.uuid4()}"},
                json={"milestone_id": ms_ids[0], "currency": "USD"},
            )
            assert bad_curr.status_code == 422
            assert bad_curr.json()["error"]["code"] == "CURRENCY_MISMATCH"

            # 3. Cashfree dual-provider order succeeds with authoritative breakdown snapshot
            cf_idem = f"cf-idem-{uuid.uuid4()}"
            cf_resp = await client.post(
                "/api/v1/payments/orders",
                headers={**fin_h, "Idempotency-Key": cf_idem},
                json={
                    "milestone_id": ms_ids[0],
                    "provider": "cashfree",
                    "amount": "10000.00",
                    "currency": "INR",
                },
            )
            assert cf_resp.status_code == 201, cf_resp.text
            cf_body = cf_resp.json()
            assert cf_body["gateway_name"] == "cashfree"
            assert cf_body["payment_session_id"].startswith("cf_sess_sbx_")
            assert cf_body["fee_rule_id"] == "VRK-FEE-2026-01"
            assert cf_body["gross_amount_minor"] == 1_000_000

            # 4. Same Idempotency-Key + payload replays cleanly; different payload -> 409 Conflict
            cf_replay = await client.post(
                "/api/v1/payments/orders",
                headers={**fin_h, "Idempotency-Key": cf_idem},
                json={"milestone_id": ms_ids[0], "provider": "cashfree"},
            )
            assert cf_replay.status_code == 201
            assert cf_replay.json()["payment_id"] == cf_body["payment_id"]

            cf_mismatch = await client.post(
                "/api/v1/payments/orders",
                headers={**fin_h, "Idempotency-Key": cf_idem},
                json={"milestone_id": ms_ids[1], "provider": "cashfree"},
            )
            assert cf_mismatch.status_code == 409
            assert cf_mismatch.json()["error"]["code"] == "IDEMPOTENCY_CONFLICT"

            # 5. Other customer and worker cannot inspect payment status (403/404 via RLS);
            # owning customer gets masked breakdown
            forbidden_status = await client.get(
                f"/api/v1/payments/{cf_body['payment_id']}/status",
                headers=other_headers,
            )
            assert forbidden_status.status_code in {403, 404}
            assert (
                await client.get(
                    f"/api/v1/payments/{cf_body['payment_id']}/status",
                    headers=f_headers,
                )
            ).status_code == 403
            owner_status = await client.get(
                f"/api/v1/payments/{cf_body['payment_id']}/status",
                headers=c_headers,
            )
            assert owner_status.status_code == 200
            assert owner_status.json()["platform_fee_minor"] == 0
            assert owner_status.json()["fee_breakdown_snapshot"] is None

            # 6. Gateway timeout during order creation records pending + status endpoint reconciles
            def _timeout_then_captured(request: httpx.Request) -> httpx.Response:
                if request.method == "POST" and request.url.path.endswith("/orders"):
                    raise httpx.ReadTimeout("Simulated Razorpay timeout")
                if request.method == "GET" and request.url.path.endswith("/payments"):
                    return httpx.Response(
                        200,
                        json={
                            "items": [
                                {
                                    "id": "pay_rec_01",
                                    "status": "captured",
                                    "amount": 1_000_000,
                                    "currency": "INR",
                                }
                            ]
                        },
                    )
                return httpx.Response(404)

            live_like_settings = app_settings.model_copy(
                update={"razorpay_key_id": "rzp_test_live", "razorpay_key_secret": "rzp_sec_live"}
            )
            app.state.payment_gateway = RazorpayAdapter(
                live_like_settings,
                transport=httpx.MockTransport(_timeout_then_captured),
            )
            timeout_idem = f"to-idem-{uuid.uuid4()}"
            to_resp = await client.post(
                "/api/v1/payments/orders",
                headers={**fin_h, "Idempotency-Key": timeout_idem},
                json={"milestone_id": ms_ids[1], "provider": "razorpay"},
            )
            assert to_resp.status_code == 503
            assert to_resp.json()["error"]["code"] == "PAYMENT_GATEWAY_TIMEOUT"

            # Replaying the exact same Idempotency-Key retrieves the persisted pending payment
            replay_pending = await client.post(
                "/api/v1/payments/orders",
                headers={**fin_h, "Idempotency-Key": timeout_idem},
                json={"milestone_id": ms_ids[1], "provider": "razorpay"},
            )
            assert replay_pending.status_code == 201
            assert replay_pending.json()["status"] == "pending"
            pending_payment_id = replay_pending.json()["payment_id"]

            # Reconcile via GET /payments/{id}/status -> transitions cleanly to captured
            reconciled = await client.get(
                f"/api/v1/payments/{pending_payment_id}/status?reconcile=true",
                headers=fin_h,
            )
            assert reconciled.status_code == 200, reconciled.text
            assert reconciled.json()["status"] == "captured"
            assert reconciled.json()["gateway_payment_id"] == "pay_rec_01"

            # Verify Cashfree live adapter formatting via MockTransport as well
            def _cf_transport(request: httpx.Request) -> httpx.Response:
                if request.method == "POST" and request.url.path.endswith("/orders"):
                    return httpx.Response(
                        200,
                        json={
                            "order_id": "cf_live_ord_01",
                            "order_currency": "INR",
                            "payment_session_id": "session_cf_live_01",
                        },
                    )
                if request.method == "GET" and "/orders/" in request.url.path:
                    return httpx.Response(
                        200,
                        json={"order_id": "cf_live_ord_01", "order_status": "PAID"},
                    )
                return httpx.Response(404)

            cf_live_settings = app_settings.model_copy(
                update={"cashfree_app_id": "cf_app", "cashfree_secret_key": "cf_sec"}
            )
            cf_adapter = CashfreeMarketplaceAdapter(
                cf_live_settings, transport=httpx.MockTransport(_cf_transport)
            )
            ord_res = await cf_adapter.create_order(
                amount_minor=100_000, currency="INR", receipt="rcpt_cf_1", idempotency_key="ik1"
            )
            assert ord_res.order_id == "cf_live_ord_01"
            assert ord_res.payment_session_id == "session_cf_live_01"
            st_res = await cf_adapter.get_payment_status(order_id="cf_live_ord_01")
            assert st_res.status == "captured"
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
