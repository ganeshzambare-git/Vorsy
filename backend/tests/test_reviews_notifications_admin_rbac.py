"""Phase 5 tests: 5-dimension BR-012 reviews, event notifications, Celery & Admin RBAC."""

import uuid
from collections.abc import AsyncIterator
from typing import Any

import fakeredis.aioredis
import pytest
from app.core.config import Settings
from app.core.jwt import generate_rsa_keypair
from app.core.mfa import generate_mfa_encryption_key
from app.db.session import create_engine_from_settings, get_db_session
from app.integrations.payments import RazorpayAdapter
from app.integrations.ses_client import SesClient
from app.main import create_app
from app.services.seed_service import seed_initial_categories, seed_rbac_roles_and_permissions
from app.services.storage_service import InMemoryObjectStorageBackend
from app.workers.notification_worker import deliver_notification_email, dispatch_notification_task
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from tests.test_block22_finance_disputes_reviews import (
    _login_admin_with_step_up,
    _setup_active_contract_with_two_milestones,
)


class _FakeBotoSes:
    def __init__(self) -> None:
        self.sent: list[dict[str, Any]] = []

    def send_email(self, **kwargs: Any) -> dict[str, Any]:
        self.sent.append(kwargs)
        return {"MessageId": f"ses-msg-{len(self.sent)}"}


@pytest.mark.asyncio
async def test_br012_5d_reviews_notifications_and_admin_rbac_matrix() -> None:
    """Verify BR-012 5-dimension mutual reviews, contact/review notifications & Admin RBAC."""
    # 1. Verify Celery notification worker & HTML-escaped SES delivery
    cfg = Settings(
        environment="testing",
        aws_access_key_id="AKIA_TEST",
        aws_secret_access_key="sec",
    )
    fake_boto = _FakeBotoSes()
    ses = SesClient(cfg, boto_ses_client=fake_boto)
    receipt = await deliver_notification_email(
        to_email="freelancer@example.com",
        title="Review Published <script>",
        body="Your contract review is now live.",
        action_url="/projects/123/review",
        settings=cfg,
        ses_client=ses,
    )
    assert receipt.accepted is True
    assert receipt.message_id == "ses-msg-1"
    assert "&lt;script&gt;" in fake_boto.sent[0]["Message"]["Body"]["Html"]["Data"]
    assert dispatch_notification_task.max_retries == 3
    assert dispatch_notification_task.retry_backoff is True

    base_settings = Settings()
    if not base_settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be configured for Phase 5 tests.")

    priv_pem, pub_pem = generate_rsa_keypair()
    mfa_key = generate_mfa_encryption_key()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-b22-p5",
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
            _proj_id, ctr_id, ms_ids, c_headers, f_headers, rev_headers, fin_headers = (
                await _setup_active_contract_with_two_milestones(
                    client, factory, app_settings, created_ids
                )
            )
            sup_headers = await _login_admin_with_step_up(
                client, factory, app_settings, created_ids, role_code="support_manager"
            )
            sa_headers = await _login_admin_with_step_up(
                client, factory, app_settings, created_ids, role_code="super_admin"
            )

            # 2. Premature review rejected before any milestone is approved
            premature = await client.post(
                "/api/v1/reviews",
                headers=c_headers,
                json={
                    "contract_id": ctr_id,
                    "dimensions": {
                        "quality_of_work": 5,
                        "communication": 5,
                        "timeliness": 5,
                        "professionalism": 5,
                        "value_for_money": 5,
                    },
                    "comment": "Too early before approval.",
                },
            )
            assert premature.status_code == 409
            assert premature.json()["error"]["code"] == "REVIEW_PRECONDITION_UNMET"

            # Out-of-range dimension rejected (422)
            bad_dim = await client.post(
                "/api/v1/reviews",
                headers=c_headers,
                json={
                    "contract_id": ctr_id,
                    "dimensions": {
                        "quality_of_work": 6,
                        "communication": 5,
                        "timeliness": 5,
                        "professionalism": 5,
                        "value_for_money": 5,
                    },
                },
            )
            assert bad_dim.status_code == 422

            # Fund, submit & approve Milestone 1 cleanly via Finance Admin
            rzp = RazorpayAdapter(app_settings)
            ord1 = (
                await client.post(
                    "/api/v1/payments/orders",
                    headers={**fin_headers, "Idempotency-Key": f"p5-ord-{uuid.uuid4()}"},
                    json={"milestone_id": ms_ids[0], "provider": "razorpay"},
                )
            ).json()
            sig1 = rzp.sign_checkout_payload(
                order_id=ord1["gateway_order_id"], payment_id="pay_p5_01"
            )
            assert (
                await client.post(
                    "/api/v1/payments/verify",
                    headers=fin_headers,
                    json={
                        "gateway_order_id": ord1["gateway_order_id"],
                        "gateway_payment_id": "pay_p5_01",
                        "gateway_signature": sig1,
                    },
                )
            ).status_code == 200
            assert (
                await client.post(
                    f"/api/v1/milestones/{ms_ids[0]}/submit",
                    headers=f_headers,
                    json={"summary": "Completed milestone 1 inspection."},
                )
            ).status_code == 200
            assert (
                await client.post(
                    f"/api/v1/milestones/{ms_ids[0]}/approve",
                    headers=c_headers,
                    json={},
                )
            ).status_code == 200

            # 3. BR-012 5-Dimension mutual blind review flow via POST /api/v1/reviews
            r_client = await client.post(
                "/api/v1/reviews",
                headers=c_headers,
                json={
                    "contract_id": ctr_id,
                    "dimensions": {
                        "quality_of_work": 5,
                        "communication": 4,
                        "timeliness": 5,
                        "professionalism": 5,
                        "value_for_money": 4,
                    },
                    "comment": "Reliable field delivery across all milestones.",
                },
            )
            assert r_client.status_code == 201, r_client.text
            rc_body = r_client.json()
            assert rc_body["rating"] == 5
            assert rc_body["dimensions"]["communication"] == 4
            assert rc_body["is_published"] is False

            # Counterparty cannot read unpublished blind review yet
            blind_list = await client.get(
                f"/api/v1/contracts/{ctr_id}/reviews", headers=f_headers
            )
            assert blind_list.status_code == 200
            assert blind_list.json() == []

            # Freelancer submits 2nd review -> immediate mutual reveal + review.published notifs
            r_free = await client.post(
                "/api/v1/reviews",
                headers=f_headers,
                json={
                    "contract_id": ctr_id,
                    "dimensions": {
                        "quality_of_work": 5,
                        "communication": 5,
                        "timeliness": 4,
                        "professionalism": 5,
                        "value_for_money": 5,
                    },
                    "comment": "Clear client specifications and fast approvals.",
                },
            )
            assert r_free.status_code == 201, r_free.text
            assert r_free.json()["is_published"] is True

            revealed = await client.get(
                f"/api/v1/contracts/{ctr_id}/reviews", headers=f_headers
            )
            assert len(revealed.json()) == 2

            # Freelancer notification inbox includes review.published
            notifs_f = await client.get("/api/v1/notifications", headers=f_headers)
            assert notifs_f.status_code == 200
            titles_f = [n["title"] for n in notifs_f.json()["items"]]
            assert any("Mutual review published" in t for t in titles_f)

            # 4. Admin RBAC Permission Matrix checks across Admin endpoints
            # Project Reviewer: allowed overview & projects/pending, denied finance & ledger
            ov_rev = await client.get("/api/v1/admin/overview", headers=rev_headers)
            assert ov_rev.status_code == 200
            assert (
                await client.get("/api/v1/admin/projects/pending", headers=rev_headers)
            ).status_code == 200
            assert (
                await client.get("/api/v1/admin/finance/summary", headers=rev_headers)
            ).status_code == 403
            ldg_rev = await client.get("/api/v1/admin/ledger", headers=rev_headers)
            assert ldg_rev.status_code == 403
            assert (
                await client.get("/api/v1/admin/disputes", headers=rev_headers)
            ).status_code == 403

            # Finance Manager: finance/summary & ledger OK; projects denied
            assert (
                await client.get("/api/v1/admin/finance/summary", headers=fin_headers)
            ).status_code == 200
            ldg_fin = await client.get("/api/v1/admin/ledger", headers=fin_headers)
            assert ldg_fin.status_code == 200
            assert (
                await client.get("/api/v1/admin/projects/pending", headers=fin_headers)
            ).status_code == 403

            # Support Agent: allowed disputes & review moderation; denied ledger
            assert (
                await client.get("/api/v1/admin/disputes", headers=sup_headers)
            ).status_code == 200
            ldg_sup = await client.get("/api/v1/admin/ledger", headers=sup_headers)
            assert ldg_sup.status_code == 403
            mod_ok = await client.post(
                f"/api/v1/admin/reviews/{rc_body['id']}/moderate",
                headers=sup_headers,
                json={"moderated_status": "hidden"},
            )
            assert mod_ok.status_code == 200
            assert mod_ok.json()["moderated_status"] == "hidden"

            # Super Admin: full audit logs & finance + projects access
            assert (
                await client.get("/api/v1/admin/audit-logs", headers=sa_headers)
            ).status_code == 200
            assert (await client.get("/api/v1/admin/ledger", headers=sa_headers)).status_code == 200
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
