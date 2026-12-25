"""Phase 3 tests: Razorpay escrow, ledger, webhooks, refunds, payouts, disputes & blind reviews."""

import json
import uuid
from collections.abc import AsyncIterator
from io import BytesIO

import fakeredis.aioredis
import pyotp
import pytest
from app.core.config import Settings
from app.core.jwt import generate_rsa_keypair
from app.core.mfa import generate_mfa_encryption_key
from app.core.security import hash_password
from app.db.session import create_engine_from_settings, get_db_session
from app.integrations.razorpay_client import RazorpayClient
from app.main import create_app
from app.models.contracts import Milestone
from app.models.identity import User
from app.models.marketplace import Category
from app.services.seed_service import seed_initial_categories, seed_rbac_roles_and_permissions
from app.services.storage_service import InMemoryObjectStorageBackend
from app.workers.upload_scan_worker import ScanVerdict, process_upload_scan
from httpx import ASGITransport, AsyncClient
from PIL import Image
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker


class _CleanScanner:
    async def scan_bytes(self, _data: bytes) -> ScanVerdict:
        return ScanVerdict(clean=True)


def _make_clean_png() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (32, 32), color=(15, 118, 110)).save(buf, format="PNG")
    return buf.getvalue()


async def _login(client: AsyncClient, *, email: str, password: str) -> dict[str, str]:
    client.cookies.clear()
    resp = await client.post("/api/v1/auth/login", json={"identifier": email, "password": password})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    client.cookies.clear()
    return {
        "Authorization": f"Bearer {body['access_token']}",
        "X-CSRF-Token": body["csrf_token"],
        "Cookie": f"vorksy_csrf_token={body['csrf_token']}",
        "Origin": "http://localhost:3000",
    }


async def _create_active_user(
    factory: async_sessionmaker[AsyncSession],
    *,
    account_type: str,
    created_ids: list[uuid.UUID],
    password: str = "Vorksy#Day2Fin!2026",  # noqa: S107
) -> tuple[uuid.UUID, str]:
    suffix = uuid.uuid4().hex[:8]
    email = f"fin-{account_type}-{suffix}@example.com"
    phone = f"+9196{int(suffix, 16) % 100000000:08d}"
    pw_hash = hash_password(password)
    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
        user = User(
            email=email,
            phone_e164=phone,
            password_hash=pw_hash,
            account_type=account_type,
            full_name=f"Fin {account_type.title()} {suffix}",
            status="active",
        )
        sess.add(user)
        await sess.flush()
        created_ids.append(user.id)
        await sess.commit()
        return user.id, email


async def _grant_admin_role_and_mfa(
    factory: async_sessionmaker[AsyncSession],
    *,
    admin_user_id: uuid.UUID,
    role_code: str,
    app_settings: Settings,
) -> str:
    from app.core.mfa import encrypt_totp_secret

    secret = pyotp.random_base32()
    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        row = (
            await sess.execute(text("SELECT id FROM admin_roles WHERE code = :c"), {"c": role_code})
        ).scalar_one()
        user = (await sess.execute(select(User).where(User.id == admin_user_id))).scalar_one()
        user.mfa_enabled = True
        user.mfa_secret_encrypted = encrypt_totp_secret(secret, app_settings)
        await sess.execute(
            text(
                "INSERT INTO user_admin_roles (id, user_id, role_id) "
                "VALUES (gen_random_uuid(), :u, :r) ON CONFLICT DO NOTHING"
            ),
            {"u": str(admin_user_id), "r": str(row)},
        )
        await sess.commit()
    return secret


async def _login_admin_with_step_up(
    client: AsyncClient,
    factory: async_sessionmaker[AsyncSession],
    app_settings: Settings,
    created_ids: list[uuid.UUID],
    *,
    role_code: str,
) -> dict[str, str]:
    uid, email = await _create_active_user(factory, account_type="admin", created_ids=created_ids)
    secret = await _grant_admin_role_and_mfa(
        factory, admin_user_id=uid, role_code=role_code, app_settings=app_settings
    )
    login_resp = await client.post(
        "/api/v1/auth/login", json={"identifier": email, "password": "Vorksy#Day2Fin!2026"}
    )
    assert login_resp.status_code == 200
    tok = login_resp.json()["access_token"]
    csrf = login_resp.json()["csrf_token"]
    client.cookies.clear()
    chal = await client.post(
        "/api/v1/auth/admin/mfa/challenge",
        headers={
            "Authorization": f"Bearer {tok}",
            "X-CSRF-Token": csrf,
            "Cookie": f"vorksy_csrf_token={csrf}",
            "Origin": "http://localhost:3000",
        },
        json={"code": pyotp.TOTP(secret).now()},
    )
    assert chal.status_code == 200, chal.text
    client.cookies.clear()
    body = chal.json()
    return {
        "Authorization": f"Bearer {body['access_token']}",
        "X-CSRF-Token": body["csrf_token"],
        "Cookie": f"vorksy_csrf_token={body['csrf_token']}",
        "Origin": "http://localhost:3000",
    }


@pytest.fixture
async def block22_env() -> AsyncIterator[
    tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        InMemoryObjectStorageBackend,
        list[uuid.UUID],
    ]
]:
    base_settings = Settings()
    if not base_settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be configured for Block 2.2 tests.")

    priv_pem, pub_pem = generate_rsa_keypair()
    mfa_key = generate_mfa_encryption_key()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-b22-key",
            "mfa_encryption_key": mfa_key,
            "hibp_enabled": False,
            "redis_required": True,
            "login_ip_limit_count": 100,
            "otp_phone_limit_count": 50,
            "celery_task_always_eager": True,
            "platform_fee_bps": 1000,
            "gst_on_fee_bps": 1800,
            "tds_withholding_bps": 100,
            "tds_annual_threshold_minor": 500_000,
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

    created_user_ids: list[uuid.UUID] = []
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://testserver",
        ) as client:
            yield client, factory, app_settings, storage, created_user_ids
    finally:
        await fake_redis.aclose()
        await engine.dispose()
        if created_user_ids and base_settings.test_migration_database_url:
            mig_engine = create_engine_from_settings(
                base_settings.model_copy(
                    update={"database_url": base_settings.test_migration_database_url}
                )
            )
            async with mig_engine.begin() as conn:
                for uid in created_user_ids:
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


async def _setup_active_contract_with_two_milestones(
    client: AsyncClient,
    factory: async_sessionmaker[AsyncSession],
    app_settings: Settings,
    created_ids: list[uuid.UUID],
) -> tuple[str, str, list[str], dict[str, str], dict[str, str], dict[str, str], dict[str, str]]:
    _c_uid, c_email = await _create_active_user(
        factory, account_type="client", created_ids=created_ids
    )
    c_headers = await _login(client, email=c_email, password="Vorksy#Day2Fin!2026")
    cp = await client.post(
        "/api/v1/clients/profile",
        headers=c_headers,
        json={
            "display_name": "Vorksy Infra Finance Client",
            "client_type": "business",
            "country_code": "IN",
            "city": "Bengaluru",
            "postal_code": "560001",
        },
    )
    assert cp.status_code == 201

    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        cat_id = str(
            (
                await sess.execute(select(Category.id).where(Category.slug == "electrical"))
            ).scalar_one()
        )

    draft = await client.post(
        "/api/v1/projects",
        headers=c_headers,
        json={
            "title": "Substation Earthing & Panel Testing",
            "category_id": cat_id,
            "service_mode": "onsite",
        },
    )
    assert draft.status_code == 201
    proj_id = draft.json()["id"]

    await client.patch(
        f"/api/v1/projects/{proj_id}/steps/2",
        headers=c_headers,
        json={
            "description": "Substation earthing and relay commissioning across two phases.",
            "scope_of_work": "Excavate pits, bond strips, test impedance.",
        },
    )
    await client.patch(
        f"/api/v1/projects/{proj_id}/steps/3",
        headers=c_headers,
        json={
            "country_code": "IN",
            "region_state": "Karnataka",
            "city": "Bengaluru",
            "postal_code": "560001",
            "address_line": "Peenya Phase 2",
            "location_confirmed": True,
        },
    )
    await client.patch(
        f"/api/v1/projects/{proj_id}/steps/4",
        headers=c_headers,
        json={"estimated_start_date": "2027-01-10"},
    )
    await client.patch(
        f"/api/v1/projects/{proj_id}/steps/5",
        headers=c_headers,
        json={"required_skills": ["Electrical", "Earthing"], "experience_level": "intermediate"},
    )
    await client.patch(
        f"/api/v1/projects/{proj_id}/steps/6",
        headers=c_headers,
        json={
            "milestones": [
                {"sequence_no": 1, "title": "Stage 1 Prep"},
                {"sequence_no": 2, "title": "Stage 2 Testing"},
            ]
        },
    )
    await client.patch(
        f"/api/v1/projects/{proj_id}/steps/8",
        headers=c_headers,
        json={"privacy_acknowledged": True, "terms_acknowledged": True},
    )
    sub_resp = await client.post(f"/api/v1/projects/{proj_id}/submit", headers=c_headers, json={})
    assert sub_resp.status_code == 200

    rev_headers = await _login_admin_with_step_up(
        client, factory, app_settings, created_ids, role_code="project_reviewer"
    )
    assert (
        await client.post(f"/api/v1/admin/projects/{proj_id}/approve", headers=rev_headers, json={})
    ).status_code == 200

    _f_uid, f_email = await _create_active_user(
        factory, account_type="freelancer", created_ids=created_ids
    )
    f_headers = await _login(client, email=f_email, password="Vorksy#Day2Fin!2026")
    assert (
        await client.post(
            "/api/v1/freelancers/profile",
            headers=f_headers,
            json={
                "full_name": "Contracted Electrical Pro",
                "headline": "Class-A Industrial Wireman",
                "experience_years": 9,
                "country_code": "IN",
                "city": "Bengaluru",
                "postal_code": "560001",
            },
        )
    ).status_code == 201

    ap = await client.post(
        f"/api/v1/freelancers/projects/{proj_id}/apply",
        headers=f_headers,
        json={
            "cover_letter": "Fully licensed team ready to execute both stages cleanly.",
            "estimated_days": 14,
        },
    )
    assert ap.status_code == 201
    app_id = ap.json()["id"]

    hire = await client.post(
        f"/api/v1/clients/applications/{app_id}/accept", headers=c_headers, json={}
    )
    assert hire.status_code == 200
    contract_id = hire.json()["contract"]["id"]

    # Admin-only financial pricing for test milestones (clients/workers never set budgets/amounts)
    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        ms_rows = (
            await sess.execute(
                select(Milestone).where(Milestone.contract_id == uuid.UUID(contract_id))
            )
        ).scalars().all()
        for row in ms_rows:
            row.amount_minor = 1_000_000
        await sess.commit()

    exec_resp = await client.get(f"/api/v1/clients/projects/{proj_id}/execution", headers=c_headers)
    assert exec_resp.status_code == 200
    ms_ids = [ms["id"] for ms in exec_resp.json()[0]["milestones"]]
    assert len(ms_ids) == 2

    fin_headers = await _login_admin_with_step_up(
        client, factory, app_settings, created_ids, role_code="finance_manager"
    )
    return proj_id, contract_id, ms_ids, c_headers, f_headers, rev_headers, fin_headers


async def test_escrow_webhook_refund_payout_tds_and_ledger_reconciliation(
    block22_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        InMemoryObjectStorageBackend,
        list[uuid.UUID],
    ],
) -> None:
    """Verify G5/G6/G7: order, HMAC capture, webhook replay, refund guard, payout+TDS & ledger."""
    client, _factory, app_settings, _storage, created_ids = block22_env
    _proj_id, _ctr_id, ms_ids, c_headers, f_headers, rev_headers, fin_headers = (
        await _setup_active_contract_with_two_milestones(
            client, _factory, app_settings, created_ids
        )
    )
    rzp = RazorpayClient(app_settings)

    # 1. Admin Finance creates order for Milestone 1 (non-finance admin & worker blocked 403)
    assert (
        await client.post(
            "/api/v1/payments/orders",
            headers={**rev_headers, "Idempotency-Key": f"blk-r-{uuid.uuid4()}"},
            json={"milestone_id": ms_ids[0]},
        )
    ).status_code == 403
    assert (
        await client.post(
            "/api/v1/payments/orders",
            headers={**f_headers, "Idempotency-Key": f"blk-f-{uuid.uuid4()}"},
            json={"milestone_id": ms_ids[0]},
        )
    ).status_code == 403

    ord1 = await client.post(
        "/api/v1/payments/orders",
        headers={**fin_headers, "Idempotency-Key": f"idem-{uuid.uuid4()}"},
        json={"milestone_id": ms_ids[0]},
    )
    assert ord1.status_code == 201, ord1.text
    o1 = ord1.json()
    assert o1["gross_amount_minor"] == 1_000_000
    assert o1["platform_fee_minor"] == 100_000
    assert o1["tax_minor"] == 18_000
    assert o1["net_escrow_minor"] == 882_000

    # 2. Invalid checkout signature rejected (401)
    bad_verify = await client.post(
        "/api/v1/payments/verify",
        headers=fin_headers,
        json={
            "gateway_order_id": o1["gateway_order_id"],
            "gateway_payment_id": "pay_sbx_invalid",
            "gateway_signature": "0" * 64,
        },
    )
    assert bad_verify.status_code == 401

    # 3. Signed payment.captured webhook fails closed on bad sig, then captures idempotently
    wh_body = json.dumps(
        {
            "event_id": f"evt_{uuid.uuid4().hex[:12]}",
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_sbx_webhook_01",
                        "order_id": o1["gateway_order_id"],
                    }
                }
            },
        }
    ).encode("utf-8")
    assert (
        await client.post(
            "/api/v1/webhooks/razorpay",
            content=wh_body,
            headers={"X-Razorpay-Signature": "deadbeef" * 8},
        )
    ).status_code == 401

    wh_sig = rzp.sign_webhook_body(wh_body)
    wh_ok = await client.post(
        "/api/v1/webhooks/razorpay",
        content=wh_body,
        headers={"X-Razorpay-Signature": wh_sig},
    )
    assert wh_ok.status_code == 200
    assert wh_ok.json()["duplicate"] is False
    assert wh_ok.json()["processing_status"] == "processed"

    # Replay same webhook -> duplicate=True cleanly
    wh_dup = await client.post(
        "/api/v1/webhooks/razorpay",
        content=wh_body,
        headers={"X-Razorpay-Signature": wh_sig},
    )
    assert wh_dup.status_code == 200
    assert wh_dup.json()["duplicate"] is True

    # 4. Pre-work Admin Finance refund on funded Milestone 1 succeeds (client blocked 403)
    assert (
        await client.post(
            "/api/v1/refunds",
            headers=c_headers,
            json={"payment_id": o1["payment_id"], "reason": "Unauthorized customer refund"},
        )
    ).status_code == 403
    refund_ok = await client.post(
        "/api/v1/refunds",
        headers=fin_headers,
        json={
            "payment_id": o1["payment_id"],
            "reason": "Client rescheduled site electrical shutdown window.",
        },
    )
    assert refund_ok.status_code == 201, refund_ok.text
    assert refund_ok.json()["amount_minor"] == 1_000_000
    assert refund_ok.json()["status"] == "succeeded"

    # 5. Admin Finance funds Milestone 2 via checkout signature verification
    ord2 = await client.post(
        "/api/v1/payments/orders",
        headers={**fin_headers, "Idempotency-Key": f"idem-{uuid.uuid4()}"},
        json={"milestone_id": ms_ids[1]},
    )
    assert ord2.status_code == 201
    o2 = ord2.json()
    pay2_id = "pay_sbx_verified_02"
    sig2 = rzp.sign_checkout_payload(order_id=o2["gateway_order_id"], payment_id=pay2_id)
    cap2 = await client.post(
        "/api/v1/payments/verify",
        headers=fin_headers,
        json={
            "gateway_order_id": o2["gateway_order_id"],
            "gateway_payment_id": pay2_id,
            "gateway_signature": sig2,
        },
    )
    assert cap2.status_code == 200
    assert cap2.json()["status"] == "captured"

    # Freelancer submits milestone 2 -> non-admin cannot refund (403); client cannot self-refund
    sub = await client.post(
        f"/api/v1/milestones/{ms_ids[1]}/submit",
        headers=f_headers,
        json={"summary": "Completed testing and attached signed checklist readings."},
    )
    assert sub.status_code == 200
    assert (
        await client.post(
            "/api/v1/refunds",
            headers=c_headers,
            json={"payment_id": o2["payment_id"], "reason": "Attempt refund after submission"},
        )
    ).status_code == 403

    # Client approves milestone 2 -> queues Payout; only Finance Admin sees /payouts/my
    appr = await client.post(f"/api/v1/milestones/{ms_ids[1]}/approve", headers=c_headers, json={})
    assert appr.status_code == 200

    assert (await client.get("/api/v1/payouts/my", headers=f_headers)).status_code == 403
    assert (await client.get("/api/v1/payments/my", headers=f_headers)).status_code == 403
    assert (await client.get("/api/v1/ledger/my", headers=f_headers)).status_code == 403
    c_pays = await client.get("/api/v1/payments/my", headers=c_headers)
    assert c_pays.status_code == 200
    assert len(c_pays.json()) >= 1
    assert all(
        item["platform_fee_minor"] == 0 and item["fee_breakdown_snapshot"] is None
        for item in c_pays.json()
    )

    payouts_resp = await client.get("/api/v1/payouts/my", headers=fin_headers)
    assert payouts_resp.status_code == 200
    matching_payouts = [p for p in payouts_resp.json() if p["milestone_id"] == ms_ids[1]]
    assert len(matching_payouts) == 1
    payout = matching_payouts[0]
    assert payout["gross_amount_minor"] == 882_000
    assert payout["withholding_tax_minor"] == 8_820  # 1% TDS
    assert payout["net_payout_minor"] == 873_180
    assert payout["status"] == "queued"

    # Project reviewer cannot settle payout (403); Finance Manager with step-up settles payout
    assert (
        await client.post(
            f"/api/v1/admin/payouts/{payout['id']}/settle", headers=rev_headers, json={}
        )
    ).status_code == 403

    settled = await client.post(
        f"/api/v1/admin/payouts/{payout['id']}/settle", headers=fin_headers, json={}
    )
    assert settled.status_code == 200, settled.text
    assert settled.json()["status"] == "settled"

    # Finance reconciliation proves debits == credits across entire ledger
    summary = await client.get("/api/v1/admin/finance/summary", headers=fin_headers)
    assert summary.status_code == 200
    assert summary.json()["ledger_balanced"] is True
    assert summary.json()["total_debits_minor"] == summary.json()["total_credits_minor"]
    assert summary.json()["total_debits_minor"] > 0


async def test_dispute_evidence_split_resolution_and_mutual_blind_reviews(
    block22_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        InMemoryObjectStorageBackend,
        list[uuid.UUID],
    ],
) -> None:
    """Verify G7/G8: 7-day dispute clean evidence & split, and 14-day mutual blind review reveal."""
    client, factory, app_settings, storage, created_ids = block22_env
    _proj_id, ctr_id, ms_ids, c_headers, f_headers, _rev_headers, fin_headers = (
        await _setup_active_contract_with_two_milestones(
            client, factory, app_settings, created_ids
        )
    )
    rzp = RazorpayClient(app_settings)

    # Admin Finance funds Milestone 1 (net escrow = 882,000)
    o1 = (
        await client.post(
            "/api/v1/payments/orders",
            headers={**fin_headers, "Idempotency-Key": f"idem-{uuid.uuid4()}"},
            json={"milestone_id": ms_ids[0]},
        )
    ).json()
    sig1 = rzp.sign_checkout_payload(order_id=o1["gateway_order_id"], payment_id="pay_disp_01")
    assert (
        await client.post(
            "/api/v1/payments/verify",
            headers=fin_headers,
            json={
                "gateway_order_id": o1["gateway_order_id"],
                "gateway_payment_id": "pay_disp_01",
                "gateway_signature": sig1,
            },
        )
    ).status_code == 200

    # Open dispute on Milestone 1 -> sets 7-day evidence deadline
    disp_resp = await client.post(
        "/api/v1/disputes",
        headers=c_headers,
        json={
            "contract_id": ctr_id,
            "milestone_id": ms_ids[0],
            "reason_code": "quality_deficiency",
            "description": "Earth pit resistance measured above specification threshold.",
        },
    )
    assert disp_resp.status_code == 201, disp_resp.text
    disp_id = disp_resp.json()["id"]
    assert disp_resp.json()["evidence_deadline_at"] is not None

    # Upload clean dispute evidence
    png_bytes = _make_clean_png()
    presign = await client.post(
        "/api/v1/uploads/presign",
        headers=f_headers,
        json={
            "entity_type": "dispute",
            "entity_id": disp_id,
            "filename": "calibrated_meter.png",
            "mime_type": "image/png",
            "size_bytes": len(png_bytes),
        },
    )
    assert presign.status_code == 201
    ev_id = uuid.UUID(presign.json()["upload_id"])
    await storage.put_object_bytes(
        bucket=app_settings.s3_uploads_bucket,
        key=presign.json()["object_key"],
        data=png_bytes,
        content_type="image/png",
    )
    import hashlib

    assert (
        await client.post(
            f"/api/v1/uploads/{ev_id}/complete",
            headers=f_headers,
            json={"expected_sha256": hashlib.sha256(png_bytes).hexdigest()},
        )
    ).status_code == 202
    async with factory() as sess:
        assert (
            await process_upload_scan(
                sess,
                upload_id=ev_id,
                storage=storage,
                scanner=_CleanScanner(),
                settings=app_settings,
            )
        ) == "clean"

    ev_attach = await client.post(
        f"/api/v1/disputes/{disp_id}/evidence",
        headers=f_headers,
        json={"attachment_ids": [str(ev_id)]},
    )
    assert ev_attach.status_code == 200
    assert len(ev_attach.json()["evidence_attachments"]) == 1

    # Admin resolves split: 400,000 back to client + 482,000 to freelancer (= 882,000 escrow)
    res_resp = await client.post(
        f"/api/v1/admin/disputes/{disp_id}/resolve",
        headers=fin_headers,
        json={
            "resolution": "resolved_split",
            "resolution_notes": "Shared rework credit approved after reviewing meter evidence.",
            "split_client_minor": 400_000,
            "split_freelancer_minor": 482_000,
        },
    )
    assert res_resp.status_code == 200, res_resp.text
    assert res_resp.json()["status"] == "resolved_split"

    # Mutual Blind Reviews (G8): Milestone 1 was marked approved during split -> eligible for review
    rev_c = await client.post(
        f"/api/v1/contracts/{ctr_id}/reviews",
        headers=c_headers,
        json={"rating": 4, "comment": "Prompt response during dispute resolution."},
    )
    assert rev_c.status_code == 201, rev_c.text
    assert rev_c.json()["is_published"] is False  # blind until counterparty submits or 14 days

    # Counterparty cannot see unpublished review yet
    f_view_before = await client.get(f"/api/v1/contracts/{ctr_id}/reviews", headers=f_headers)
    assert f_view_before.status_code == 200
    assert f_view_before.json() == []

    # Freelancer submits review -> both publish immediately!
    rev_f = await client.post(
        f"/api/v1/contracts/{ctr_id}/reviews",
        headers=f_headers,
        json={"rating": 5, "comment": "Fair and clear client communication."},
    )
    assert rev_f.status_code == 201
    assert rev_f.json()["is_published"] is True

    c_view_after = await client.get(f"/api/v1/contracts/{ctr_id}/reviews", headers=c_headers)
    assert c_view_after.status_code == 200
    assert len(c_view_after.json()) == 2
    assert all(r["is_published"] is True for r in c_view_after.json())

    # Check notification inbox & mark-all-read works under owner RLS
    inbox = await client.get("/api/v1/notifications", headers=f_headers)
    assert inbox.status_code == 200
    assert inbox.json()["unread_count"] >= 1
    mark_all = await client.post("/api/v1/notifications/read-all", headers=f_headers)
    assert mark_all.status_code == 200
    assert mark_all.json()["marked_read"] >= 1
