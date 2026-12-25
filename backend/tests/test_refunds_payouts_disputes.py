"""Phase 4 tests: Explicit payout requests, KYC gates, BR-010 dispute locks & async refunds."""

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
from app.models.contracts import Milestone
from app.models.profiles import FreelancerProfile
from app.services.seed_service import seed_initial_categories, seed_rbac_roles_and_permissions
from app.services.storage_service import InMemoryObjectStorageBackend
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from tests.test_block22_finance_disputes_reviews import (
    _setup_active_contract_with_two_milestones,
)


@pytest.mark.asyncio
async def test_explicit_payout_request_kyc_gate_br010_lock_and_async_refunds() -> None:
    """Verify KYC/payout_ready, Idempotency-Key, BR-010 dispute locks, and Cashfree refunds."""
    base_settings = Settings()
    if not base_settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be configured for Phase 4 tests.")

    priv_pem, pub_pem = generate_rsa_keypair()
    mfa_key = generate_mfa_encryption_key()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-b22-p4",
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
            _proj_id, ctr_id, ms_ids, c_headers, f_headers, _rev_h, fin_h = (
                await _setup_active_contract_with_two_milestones(
                    client, factory, app_settings, created_ids
                )
            )
            rzp = RazorpayAdapter(app_settings)
            cf = CashfreeMarketplaceAdapter(app_settings)

            # 1. Fund Milestone 1 (Cashfree) & Milestone 2 (Razorpay) via Finance Admin
            cf_ord = (
                await client.post(
                    "/api/v1/payments/orders",
                    headers={**fin_h, "Idempotency-Key": f"p4-cf-{uuid.uuid4()}"},
                    json={"milestone_id": ms_ids[0], "provider": "cashfree"},
                )
            ).json()
            now_ts = str(int(time.time()))
            cf_cap_body = json.dumps(
                {
                    "event_id": f"cf_cap_{uuid.uuid4().hex[:10]}",
                    "type": "PAYMENT_SUCCESS_WEBHOOK",
                    "data": {
                        "order": {
                            "order_id": cf_ord["gateway_order_id"],
                            "order_amount": 10000.00,
                            "order_currency": "INR",
                        },
                        "payment": {
                            "cf_payment_id": "cf_pay_p4_01",
                            "payment_amount": 10000.00,
                            "payment_currency": "INR",
                            "payment_status": "SUCCESS",
                        },
                    },
                }
            ).encode("utf-8")
            assert (
                await client.post(
                    "/api/v1/payments/webhooks/cashfree",
                    content=cf_cap_body,
                    headers={
                        "x-webhook-timestamp": now_ts,
                        "x-webhook-signature": cf.sign_webhook_body(
                            raw_body=cf_cap_body, timestamp=now_ts
                        ),
                    },
                )
            ).status_code == 200

            rzp_ord = (
                await client.post(
                    "/api/v1/payments/orders",
                    headers={**fin_h, "Idempotency-Key": f"p4-rzp-{uuid.uuid4()}"},
                    json={"milestone_id": ms_ids[1], "provider": "razorpay"},
                )
            ).json()
            sig2 = rzp.sign_checkout_payload(
                order_id=rzp_ord["gateway_order_id"], payment_id="pay_p4_02"
            )
            assert (
                await client.post(
                    "/api/v1/payments/verify",
                    headers=fin_h,
                    json={
                        "gateway_order_id": rzp_ord["gateway_order_id"],
                        "gateway_payment_id": "pay_p4_02",
                        "gateway_signature": sig2,
                    },
                )
            ).status_code == 200

            # 2. Cashfree async partial refund on Milestone 1 -> status 'processing' then webhook
            ref_resp = await client.post(
                "/api/v1/refunds",
                headers={**fin_h, "Idempotency-Key": f"p4-ref-{uuid.uuid4()}"},
                json={
                    "payment_id": cf_ord["payment_id"],
                    "amount_minor": 200_000,
                    "reason": "Agreed partial scope reduction before milestone submission.",
                },
            )
            assert ref_resp.status_code == 201, ref_resp.text
            ref_body = ref_resp.json()
            assert ref_body["status"] == "processing"

            # Exceeding remaining refundable balance fails fail-closed
            over_ref = await client.post(
                "/api/v1/refunds",
                headers={**fin_h, "Idempotency-Key": f"p4-over-{uuid.uuid4()}"},
                json={
                    "payment_id": cf_ord["payment_id"],
                    "amount_minor": 900_000,
                    "reason": "Attempt refund exceeding remaining 8000 balance.",
                },
            )
            assert over_ref.status_code == 422

            # Cashfree refund webhook transitions processing -> succeeded
            cf_ref_body = json.dumps(
                {
                    "event_id": f"cf_ref_{uuid.uuid4().hex[:10]}",
                    "type": "REFUND_STATUS_WEBHOOK",
                    "data": {
                        "refund": {
                            "cf_refund_id": ref_body["gateway_refund_id"],
                            "order_id": cf_ord["gateway_order_id"],
                            "refund_status": "SUCCESS",
                        }
                    },
                }
            ).encode("utf-8")
            assert (
                await client.post(
                    "/api/v1/payments/webhooks/cashfree",
                    content=cf_ref_body,
                    headers={
                        "x-webhook-timestamp": now_ts,
                        "x-webhook-signature": cf.sign_webhook_body(
                            raw_body=cf_ref_body, timestamp=now_ts
                        ),
                    },
                )
            ).status_code == 200

            # 3. KYC + payout_ready gate on POST /api/v1/payouts/request (Admin Finance only)
            # Client & Freelancer cannot call /payouts/request (403)
            assert (
                await client.post(
                    "/api/v1/payouts/request",
                    headers={**c_headers, "Idempotency-Key": f"p4-req-{uuid.uuid4()}"},
                    json={"milestone_id": ms_ids[1]},
                )
            ).status_code == 403
            assert (
                await client.post(
                    "/api/v1/payouts/request",
                    headers={**f_headers, "Idempotency-Key": f"p4-f-{uuid.uuid4()}"},
                    json={"milestone_id": ms_ids[1]},
                )
            ).status_code == 403

            # Unverified KYC rejected (403 PAYOUT_KYC_REQUIRED)
            kyc_fail = await client.post(
                "/api/v1/payouts/request",
                headers={**fin_h, "Idempotency-Key": f"p4-kyc-{uuid.uuid4()}"},
                json={"milestone_id": ms_ids[1]},
            )
            assert kyc_fail.status_code == 403
            assert kyc_fail.json()["error"]["code"] == "PAYOUT_KYC_REQUIRED"

            # Set KYC verified (payout_ready still False -> 403 PAYOUT_ACCOUNT_NOT_READY)
            me_f = (await client.get("/api/v1/auth/me", headers=f_headers)).json()
            async with factory() as sess:
                await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
                fp = (
                    await sess.execute(
                        select(FreelancerProfile).where(
                            FreelancerProfile.user_id == uuid.UUID(me_f["id"])
                        )
                    )
                ).scalar_one()
                fp.kyc_status = "verified"
                await sess.commit()

            not_ready = await client.post(
                "/api/v1/payouts/request",
                headers={**fin_h, "Idempotency-Key": f"p4-nr-{uuid.uuid4()}"},
                json={"milestone_id": ms_ids[1]},
            )
            assert not_ready.status_code == 403
            assert not_ready.json()["error"]["code"] == "PAYOUT_ACCOUNT_NOT_READY"

            # Mark payout_ready=True and milestone 2 as 'approved' in DB without payout yet
            async with factory() as sess:
                await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
                fp = (
                    await sess.execute(
                        select(FreelancerProfile).where(
                            FreelancerProfile.user_id == uuid.UUID(me_f["id"])
                        )
                    )
                ).scalar_one()
                fp.payout_ready = True
                ms2 = (
                    await sess.execute(
                        select(Milestone).where(Milestone.id == uuid.UUID(ms_ids[1]))
                    )
                ).scalar_one()
                ms2.status = "approved"
                await sess.commit()

            # 4. Contract-level active dispute blocks payout request under BR-010
            disp_open = await client.post(
                "/api/v1/disputes",
                headers=c_headers,
                json={
                    "contract_id": ctr_id,
                    "reason_code": "quality_deficiency",
                    "description": "Opening contract-wide quality hold to verify BR-010 lock.",
                },
            )
            assert disp_open.status_code == 201, disp_open.text
            disp_id = disp_open.json()["id"]

            blocked_req = await client.post(
                "/api/v1/payouts/request",
                headers={**fin_h, "Idempotency-Key": f"p4-blk-{uuid.uuid4()}"},
                json={"milestone_id": ms_ids[1]},
            )
            assert blocked_req.status_code == 409
            assert blocked_req.json()["error"]["code"] == "PAYOUT_BLOCKED_BY_DISPUTE"

            # Admin closes the dispute cleanly -> payout request unlocks and succeeds!
            res_disp = await client.post(
                f"/api/v1/admin/disputes/{disp_id}/resolve",
                headers=fin_h,
                json={
                    "resolution": "closed",
                    "resolution_notes": "Parties resolved deliverable concern amicably.",
                },
            )
            assert res_disp.status_code == 200

            req_idem = f"p4-ok-{uuid.uuid4()}"
            ok_req = await client.post(
                "/api/v1/payouts/request",
                headers={**fin_h, "Idempotency-Key": req_idem},
                json={"milestone_id": ms_ids[1], "notes": "Milestone 2 completed cleanly."},
            )
            assert ok_req.status_code == 201, ok_req.text
            pout = ok_req.json()
            assert pout["status"] == "queued"

            # Replay same Idempotency-Key succeeds idempotently; diff milestone -> 409
            assert (
                await client.post(
                    "/api/v1/payouts/request",
                    headers={**fin_h, "Idempotency-Key": req_idem},
                    json={"milestone_id": ms_ids[1]},
                )
            ).json()["id"] == pout["id"]
            assert (
                await client.post(
                    "/api/v1/payouts/request",
                    headers={**fin_h, "Idempotency-Key": req_idem},
                    json={"milestone_id": ms_ids[0]},
                )
            ).status_code == 409

            # Duplicate active payout with fresh Idempotency-Key blocked (409)
            assert (
                await client.post(
                    "/api/v1/payouts/request",
                    headers={**fin_h, "Idempotency-Key": f"p4-dup-{uuid.uuid4()}"},
                    json={"milestone_id": ms_ids[1]},
                )
            ).status_code == 409

            # Settle payout & verify opening a dispute on settled milestone is blocked (409)
            settled = await client.post(
                f"/api/v1/admin/payouts/{pout['id']}/settle",
                headers=fin_h,
                json={"notes": "Verified release."},
            )
            assert settled.status_code == 200
            assert settled.json()["status"] == "settled"

            late_disp = await client.post(
                "/api/v1/disputes",
                headers=c_headers,
                json={
                    "contract_id": ctr_id,
                    "milestone_id": ms_ids[1],
                    "reason_code": "other",
                    "description": "Attempting post-release dispute on settled milestone 2.",
                },
            )
            assert late_disp.status_code == 409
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
