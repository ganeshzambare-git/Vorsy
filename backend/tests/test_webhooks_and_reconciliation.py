"""Tests for dual-gateway webhook verification, replay protection & reconciliation."""

import json
import time
import uuid
from collections.abc import AsyncIterator

import fakeredis.aioredis
import pytest
from app.core.config import Settings
from app.core.jwt import generate_rsa_keypair
from app.core.mfa import generate_mfa_encryption_key
from app.db.session import create_engine_from_settings, get_db_session
from app.integrations.payments import CashfreeMarketplaceAdapter, RazorpayAdapter
from app.main import create_app
from app.services.seed_service import seed_initial_categories, seed_rbac_roles_and_permissions
from app.services.storage_service import InMemoryObjectStorageBackend
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from tests.test_block22_finance_disputes_reviews import (
    _setup_active_contract_with_two_milestones,
)


@pytest.mark.asyncio
async def test_dual_provider_webhooks_replay_amount_mismatch_and_out_of_order() -> None:
    """Verify Razorpay/Cashfree signatures, timestamp replay, dedup, mismatch & failure state."""
    base_settings = Settings()
    if not base_settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be configured for webhook tests.")

    priv_pem, pub_pem = generate_rsa_keypair()
    mfa_key = generate_mfa_encryption_key()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-b22-p2",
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
            _proj_id, _ctr_id, ms_ids, _c_headers, _f_headers, _rev_h, fin_h = (
                await _setup_active_contract_with_two_milestones(
                    client, factory, app_settings, created_ids
                )
            )
            rzp = RazorpayAdapter(app_settings)
            cf = CashfreeMarketplaceAdapter(app_settings)

            # 1. Unsupported provider fails closed (422)
            unsup = await client.post(
                "/api/v1/payments/webhooks/stripe",
                content=b"{}",
            )
            assert unsup.status_code == 422

            # 2. Cashfree order creation for Milestone 1
            cf_ord = (
                await client.post(
                    "/api/v1/payments/orders",
                    headers={**fin_h, "Idempotency-Key": f"cf-wh-{uuid.uuid4()}"},
                    json={"milestone_id": ms_ids[0], "provider": "cashfree"},
                )
            ).json()

            now_ts = str(int(time.time()))
            old_ts = str(int(time.time()) - 900)

            cf_capture_body = json.dumps(
                {
                    "event_id": f"cf_evt_{uuid.uuid4().hex[:12]}",
                    "type": "PAYMENT_SUCCESS_WEBHOOK",
                    "data": {
                        "order": {
                            "order_id": cf_ord["gateway_order_id"],
                            "order_amount": 10000.00,
                            "order_currency": "INR",
                        },
                        "payment": {
                            "cf_payment_id": "cf_pay_ok_01",
                            "payment_amount": 10000.00,
                            "payment_currency": "INR",
                            "payment_status": "SUCCESS",
                        },
                    },
                }
            ).encode("utf-8")

            # Missing or expired timestamp fails closed (401)
            stale_sig = cf.sign_webhook_body(raw_body=cf_capture_body, timestamp=old_ts)
            assert (
                await client.post(
                    "/api/v1/payments/webhooks/cashfree",
                    content=cf_capture_body,
                    headers={"x-webhook-timestamp": old_ts, "x-webhook-signature": stale_sig},
                )
            ).status_code == 401

            # Amount mismatch inside signed webhook is blocked & marks processing_status=failed
            bad_amt_body = json.dumps(
                {
                    "event_id": f"cf_evt_amt_{uuid.uuid4().hex[:10]}",
                    "type": "PAYMENT_SUCCESS_WEBHOOK",
                    "data": {
                        "order": {
                            "order_id": cf_ord["gateway_order_id"],
                            "order_amount": 500.00,
                            "order_currency": "INR",
                        },
                        "payment": {
                            "cf_payment_id": "cf_pay_tampered",
                            "payment_amount": 500.00,
                            "payment_currency": "INR",
                            "payment_status": "SUCCESS",
                        },
                    },
                }
            ).encode("utf-8")
            bad_amt_sig = cf.sign_webhook_body(raw_body=bad_amt_body, timestamp=now_ts)
            mismatch_ack = await client.post(
                "/api/v1/payments/webhooks/cashfree",
                content=bad_amt_body,
                headers={"x-webhook-timestamp": now_ts, "x-webhook-signature": bad_amt_sig},
            )
            assert mismatch_ack.status_code == 200
            assert mismatch_ack.json()["processing_status"] == "failed"

            # Payment remains initiated cleanly
            st_before = await client.get(
                f"/api/v1/payments/{cf_ord['payment_id']}/status?reconcile=false",
                headers=fin_h,
            )
            assert st_before.json()["status"] == "initiated"

            # Valid Cashfree capture webhook succeeds & duplicates safely
            cf_sig = cf.sign_webhook_body(raw_body=cf_capture_body, timestamp=now_ts)
            cf_ok = await client.post(
                "/api/v1/payments/webhooks/cashfree",
                content=cf_capture_body,
                headers={"x-webhook-timestamp": now_ts, "x-webhook-signature": cf_sig},
            )
            assert cf_ok.status_code == 200, cf_ok.text
            assert cf_ok.json()["duplicate"] is False
            assert cf_ok.json()["processing_status"] == "processed"

            cf_dup = await client.post(
                "/api/v1/payments/webhooks/cashfree",
                content=cf_capture_body,
                headers={"x-webhook-timestamp": now_ts, "x-webhook-signature": cf_sig},
            )
            assert cf_dup.status_code == 200
            assert cf_dup.json()["duplicate"] is True

            # 3. Razorpay unified route: payment.failed followed by out-of-order late capture
            rzp_ord = (
                await client.post(
                    "/api/v1/payments/orders",
                    headers={**fin_h, "Idempotency-Key": f"rzp-wh-{uuid.uuid4()}"},
                    json={"milestone_id": ms_ids[1], "provider": "razorpay"},
                )
            ).json()

            fail_body = json.dumps(
                {
                    "event_id": f"evt_fail_{uuid.uuid4().hex[:10]}",
                    "event": "payment.failed",
                    "payload": {
                        "payment": {
                            "entity": {
                                "id": "pay_fail_01",
                                "order_id": rzp_ord["gateway_order_id"],
                                "amount": 1_000_000,
                                "currency": "INR",
                                "status": "failed",
                            }
                        }
                    },
                }
            ).encode("utf-8")
            fail_sig = rzp.sign_webhook_body(fail_body)
            fail_ack = await client.post(
                "/api/v1/payments/webhooks/razorpay",
                content=fail_body,
                headers={"X-Razorpay-Signature": fail_sig},
            )
            assert fail_ack.status_code == 200
            assert fail_ack.json()["processing_status"] == "processed"

            # Late out-of-order capture on already-failed payment is safely ignored
            late_cap = json.dumps(
                {
                    "event_id": f"evt_late_{uuid.uuid4().hex[:10]}",
                    "event": "payment.captured",
                    "payload": {
                        "payment": {
                            "entity": {
                                "id": "pay_late_01",
                                "order_id": rzp_ord["gateway_order_id"],
                                "amount": 1_000_000,
                                "currency": "INR",
                                "status": "captured",
                            }
                        }
                    },
                }
            ).encode("utf-8")
            late_sig = rzp.sign_webhook_body(late_cap)
            late_ack = await client.post(
                "/api/v1/payments/webhooks/razorpay",
                content=late_cap,
                headers={"X-Razorpay-Signature": late_sig},
            )
            assert late_ack.status_code == 200
            assert late_ack.json()["processing_status"] == "ignored"

            # Ledger remains 100% balanced across valid captures only
            summary = await client.get("/api/v1/admin/finance/summary", headers=fin_h)
            assert summary.status_code == 200
            assert summary.json()["ledger_balanced"] is True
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
