"""Tests for Razorpay Checkout, UPI/method persistence, customer ownership & /admin/payments."""

import json
import uuid
from collections.abc import AsyncIterator

import fakeredis.aioredis
import httpx
import pytest
from app.core.config import Settings
from app.core.jwt import generate_rsa_keypair
from app.core.mfa import generate_mfa_encryption_key
from app.db.session import create_engine_from_settings, get_db_session
from app.integrations.payments import RazorpayAdapter
from app.main import create_app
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


@pytest.mark.asyncio
async def test_razorpay_upi_checkout_authorized_webhook_customer_rls_and_admin_payments() -> None:
    """Verify PAY-01..15: Customer UPI payment, authorized vs captured, and Admin /payments."""
    base_settings = Settings()
    if not base_settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be configured for Razorpay payment tests.")

    priv_pem, pub_pem = generate_rsa_keypair()
    mfa_key = generate_mfa_encryption_key()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-rzp-test",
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
            other_c_headers = await _login(
                client, email=other_email, password="Vorksy#Day2Fin!2026"
            )

            # 1. Worker blocked (403); Customer allowed own order (201) with masked fees
            assert (
                await client.post(
                    "/api/v1/payments/orders",
                    headers={**f_headers, "Idempotency-Key": f"w-blk-{uuid.uuid4()}"},
                    json={"milestone_id": ms_ids[0], "provider": "razorpay"},
                )
            ).status_code == 403
            assert (await client.get("/api/v1/payments/my", headers=f_headers)).status_code == 403

            c_ord_res = await client.post(
                "/api/v1/payments/orders",
                headers={**c_headers, "Idempotency-Key": f"c-upi-{uuid.uuid4()}"},
                json={"milestone_id": ms_ids[0], "provider": "razorpay"},
            )
            assert c_ord_res.status_code == 201, c_ord_res.text
            c_ord = c_ord_res.json()
            assert c_ord["gross_amount_minor"] == 1_000_000
            # Internal fee breakdown stays masked on Customer response
            assert c_ord["platform_fee_minor"] == 0
            assert c_ord["tax_minor"] == 0
            assert c_ord["net_escrow_minor"] == 0
            assert c_ord["fee_breakdown_snapshot"] is None

            # Another customer cannot read this payment (RLS/ownership blocks -> 403/404)
            assert (
                await client.get(
                    f"/api/v1/payments/{c_ord['payment_id']}/status?reconcile=false",
                    headers=other_c_headers,
                )
            ).status_code in {403, 404}
            other_list = await client.get("/api/v1/payments/my", headers=other_c_headers)
            assert other_list.status_code == 200
            assert all(p["id"] != c_ord["payment_id"] for p in other_list.json())

            # 2. Signed payment.authorized webhook -> pending (NOT captured) & records method='upi'
            rzp = RazorpayAdapter(app_settings)
            auth_body = json.dumps(
                {
                    "event_id": f"evt_auth_{uuid.uuid4().hex[:10]}",
                    "event": "payment.authorized",
                    "payload": {
                        "payment": {
                            "entity": {
                                "id": "pay_upi_auth_01",
                                "order_id": c_ord["gateway_order_id"],
                                "method": "upi",
                                "vpa": "customer@okicici",
                                "status": "authorized",
                                "amount": 1_000_000,
                                "currency": "INR",
                            }
                        }
                    },
                }
            ).encode("utf-8")
            auth_ack = await client.post(
                "/api/v1/payments/webhooks/razorpay",
                content=auth_body,
                headers={"X-Razorpay-Signature": rzp.sign_webhook_body(auth_body)},
            )
            assert auth_ack.status_code == 200
            assert auth_ack.json()["processing_status"] == "processed"

            st_auth = await client.get(
                f"/api/v1/payments/{c_ord['payment_id']}/status?reconcile=false",
                headers=c_headers,
            )
            assert st_auth.status_code == 200
            assert st_auth.json()["status"] == "pending"
            assert st_auth.json()["payment_method"] == "upi"

            # 3. Signed payment.captured webhook -> captured cleanly + method='upi' persisted
            cap_body = json.dumps(
                {
                    "event_id": f"evt_cap_{uuid.uuid4().hex[:10]}",
                    "event": "payment.captured",
                    "payload": {
                        "payment": {
                            "entity": {
                                "id": "pay_upi_auth_01",
                                "order_id": c_ord["gateway_order_id"],
                                "method": "upi",
                                "vpa": "customer@okicici",
                                "status": "captured",
                                "amount": 1_000_000,
                                "currency": "INR",
                            }
                        }
                    },
                }
            ).encode("utf-8")
            cap_ack = await client.post(
                "/api/v1/payments/webhooks/razorpay",
                content=cap_body,
                headers={"X-Razorpay-Signature": rzp.sign_webhook_body(cap_body)},
            )
            assert cap_ack.status_code == 200
            assert cap_ack.json()["processing_status"] == "processed"

            # Customer sees own captured UPI payment in /payments/my
            c_my = await client.get("/api/v1/payments/my", headers=c_headers)
            assert c_my.status_code == 200
            own_row = next(p for p in c_my.json() if p["id"] == c_ord["payment_id"])
            assert own_row["status"] == "captured"
            assert own_row["payment_method"] == "upi"
            assert own_row["platform_fee_minor"] == 0

            # 4. Simulated live Razorpay checkout verification via MockTransport (card method)
            def _rzp_live_mock(request: httpx.Request) -> httpx.Response:
                if request.method == "POST" and request.url.path.endswith("/orders"):
                    return httpx.Response(
                        200,
                        json={"id": "order_live_card_02", "amount": 1_000_000, "currency": "INR"},
                    )
                if (
                    request.method == "GET"
                    and request.url.path.endswith("/payments/pay_live_card_02")
                ):
                    return httpx.Response(
                        200,
                        json={
                            "id": "pay_live_card_02",
                            "status": "captured",
                            "method": "card",
                            "card": {"last4": "4242", "network": "Visa", "type": "debit"},
                        },
                    )
                return httpx.Response(404)

            live_settings = app_settings.model_copy(
                update={
                    "razorpay_key_id": "rzp_test_livekey",
                    "razorpay_key_secret": "rzp_test_livesecret_12345",
                }
            )
            live_rzp = RazorpayAdapter(live_settings, transport=httpx.MockTransport(_rzp_live_mock))
            app.state.razorpay_client = live_rzp
            app.state.payment_gateway = live_rzp

            c_ord2 = (
                await client.post(
                    "/api/v1/payments/orders",
                    headers={**c_headers, "Idempotency-Key": f"c-card-{uuid.uuid4()}"},
                    json={"milestone_id": ms_ids[1], "provider": "razorpay"},
                )
            ).json()
            assert c_ord2["gateway_order_id"] == "order_live_card_02"
            sig2 = live_rzp.sign_checkout_payload(
                order_id="order_live_card_02", payment_id="pay_live_card_02"
            )
            cap2 = await client.post(
                "/api/v1/payments/verify",
                headers=c_headers,
                json={
                    "gateway_order_id": "order_live_card_02",
                    "gateway_payment_id": "pay_live_card_02",
                    "gateway_signature": sig2,
                },
            )
            assert cap2.status_code == 200, cap2.text
            assert cap2.json()["status"] == "captured"
            assert cap2.json()["payment_method"] == "card"

            # 5. Admin /admin/payments RBAC, filtering & CSV export
            assert (
                await client.get("/api/v1/admin/payments", headers=c_headers)
            ).status_code == 403
            assert (
                await client.get("/api/v1/admin/payments", headers=f_headers)
            ).status_code == 403
            assert (await client.get("/api/v1/admin/payments", headers=rev_h)).status_code == 403

            adm_pay = await client.get(
                f"/api/v1/admin/payments?payment_method=upi&search={c_ord['gateway_order_id']}",
                headers=fin_h,
            )
            assert adm_pay.status_code == 200, adm_pay.text
            adm_body = adm_pay.json()
            assert adm_body["total"] == 1
            assert adm_body["items"][0]["payment_method"] == "upi"
            assert adm_body["items"][0]["platform_fee_minor"] == 100_000

            csv_res = await client.get(
                f"/api/v1/admin/payments/export?payment_method=upi&search={c_ord['gateway_order_id']}",
                headers=fin_h,
            )
            assert csv_res.status_code == 200
            assert "text/csv" in csv_res.headers.get("content-type", "")
            assert c_ord["gateway_order_id"] in csv_res.text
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
