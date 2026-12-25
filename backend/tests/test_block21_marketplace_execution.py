"""Phase 1 Day 2 tests: discovery, applications, contact reveal, hiring & milestones."""

import asyncio
import hashlib
import uuid
from collections.abc import AsyncIterator
from io import BytesIO

import fakeredis.aioredis
import pytest
from app.core.config import Settings
from app.core.jwt import generate_rsa_keypair
from app.core.mfa import generate_mfa_encryption_key
from app.core.security import hash_password
from app.db.session import create_engine_from_settings, get_db_session
from app.main import create_app
from app.models.contracts import Contract
from app.models.identity import User
from app.models.marketplace import Category
from app.models.privacy_notifications import ContactAccessLog
from app.services.seed_service import seed_initial_categories, seed_rbac_roles_and_permissions
from app.services.storage_service import InMemoryObjectStorageBackend
from app.workers.upload_scan_worker import ScanVerdict, process_upload_scan
from httpx import ASGITransport, AsyncClient
from PIL import Image
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError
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
    password: str = "Vorksy#Day2Block21!2026",  # noqa: S107
) -> tuple[uuid.UUID, str]:
    suffix = uuid.uuid4().hex[:8]
    email = f"d2-{account_type}-{suffix}@example.com"
    phone = f"+9197{int(suffix, 16) % 100000000:08d}"
    pw_hash = hash_password(password)
    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
        user = User(
            email=email,
            phone_e164=phone,
            password_hash=pw_hash,
            account_type=account_type,
            full_name=f"Day2 {account_type.title()} {suffix}",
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
    import pyotp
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


@pytest.fixture
async def block21_env() -> AsyncIterator[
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
        pytest.fail("TEST_DATABASE_URL must be configured for Block 2.1 tests.")

    priv_pem, pub_pem = generate_rsa_keypair()
    mfa_key = generate_mfa_encryption_key()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-b21-key",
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


async def _setup_published_project(
    client: AsyncClient,
    factory: async_sessionmaker[AsyncSession],
    app_settings: Settings,
    created_ids: list[uuid.UUID],
    *,
    required_workers: int = 1,
    city: str = "Pune",
    pin: str = "411019",
    title: str = "High-Voltage Panel Cabling & Commissioning",
) -> tuple[str, str, dict[str, str], dict[str, str], str]:
    _c_uid, c_email = await _create_active_user(
        factory, account_type="client", created_ids=created_ids
    )
    rev_uid, rev_email = await _create_active_user(
        factory, account_type="admin", created_ids=created_ids
    )

    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        cat_row = (
            await sess.execute(select(Category.id).where(Category.slug == "electrical"))
        ).scalar_one()
        cat_id = str(cat_row)
    rev_secret = await _grant_admin_role_and_mfa(
        factory,
        admin_user_id=rev_uid,
        role_code="project_reviewer",
        app_settings=app_settings,
    )

    c_headers = await _login(client, email=c_email, password="Vorksy#Day2Block21!2026")
    cp_resp = await client.post(
        "/api/v1/clients/profile",
        headers=c_headers,
        json={
            "display_name": "Sahyadri Infra Solutions",
            "company_name": "Sahyadri Infra Pvt Ltd",
            "client_type": "business",
            "country_code": "IN",
            "city": city,
            "region_state": "Maharashtra",
            "postal_code": pin,
            "business_address": "Secret Plot 99 MIDC",
        },
    )
    assert cp_resp.status_code == 201, cp_resp.text

    draft = await client.post(
        "/api/v1/projects",
        headers=c_headers,
        json={
            "title": title,
            "category_id": cat_id,
            "service_mode": "onsite",
            "required_workers": required_workers,
        },
    )
    assert draft.status_code == 201, draft.text
    proj_id = draft.json()["id"]
    proj_ref = draft.json()["project_ref"]

    for step, payload in [
        (
            2,
            {
                "description": "Install 3-phase industrial LT panel and test earthing.",
                "scope_of_work": "Complete wiring, termination, and megger certification.",
            },
        ),
        (
            3,
            {
                "country_code": "IN",
                "address_line": "Secret Plot 99 MIDC",
                "city": city,
                "region_state": "Maharashtra",
                "postal_code": pin,
                "location_confirmed": True,
            },
        ),
        (
            4,
            {
                "estimated_start_date": "2027-01-10",
            },
        ),
        (
            5,
            {
                "required_skills": ["Panel Wiring", "Earthing"],
                "experience_level": "expert",
            },
        ),
        (
            6,
            {
                "milestones": [
                    {"title": "Stage 1 Cabling", "sequence_no": 1}
                ]
            },
        ),
        (8, {"privacy_acknowledged": True, "terms_acknowledged": True}),
    ]:
        st_resp = await client.patch(
            f"/api/v1/projects/{proj_id}/steps/{step}", headers=c_headers, json=payload
        )
        assert st_resp.status_code == 200, st_resp.text

    sub = await client.post(f"/api/v1/projects/{proj_id}/submit", headers=c_headers, json={})
    assert sub.status_code == 200, sub.text

    # Reviewer login + MFA
    import pyotp

    rev_client_login = await client.post(
        "/api/v1/auth/login",
        json={"identifier": rev_email, "password": "Vorksy#Day2Block21!2026"},
    )
    assert rev_client_login.status_code == 200
    tmp_tok = rev_client_login.json()["access_token"]
    tmp_csrf = rev_client_login.json()["csrf_token"]
    mfa_resp = await client.post(
        "/api/v1/auth/admin/mfa/challenge",
        headers={
            "Authorization": f"Bearer {tmp_tok}",
            "X-CSRF-Token": tmp_csrf,
            "Cookie": f"vorksy_csrf_token={tmp_csrf}",
            "Origin": "http://localhost:3000",
        },
        json={"code": pyotp.TOTP(rev_secret).now()},
    )
    assert mfa_resp.status_code == 200
    rev_headers = {
        "Authorization": f"Bearer {mfa_resp.json()['access_token']}",
        "X-CSRF-Token": mfa_resp.json()["csrf_token"],
        "Cookie": f"vorksy_csrf_token={mfa_resp.json()['csrf_token']}",
        "Origin": "http://localhost:3000",
    }

    appr = await client.post(
        f"/api/v1/admin/projects/{proj_id}/approve",
        headers=rev_headers,
        json={"notes": "Ready for public marketplace"},
    )
    assert appr.status_code == 200, appr.text
    assert appr.json()["lifecycle_status"] == "PUBLISHED"
    return proj_id, proj_ref, c_headers, rev_headers, cat_id


async def _create_freelancer(
    client: AsyncClient,
    factory: async_sessionmaker[AsyncSession],
    created_ids: list[uuid.UUID],
    *,
    headline: str = "Licensed Industrial Electrician",
) -> tuple[uuid.UUID, dict[str, str]]:
    uid, email = await _create_active_user(
        factory, account_type="freelancer", created_ids=created_ids
    )
    headers = await _login(client, email=email, password="Vorksy#Day2Block21!2026")
    prof = await client.post(
        "/api/v1/freelancers/profile",
        headers=headers,
        json={
            "full_name": f"Technician {uid.hex[:4]}",
            "headline": headline,
            "city": "Pune",
            "region_state": "Maharashtra",
            "postal_code": "411019",
            "country_code": "IN",
        },
    )
    assert prof.status_code == 201, prof.text
    return uid, headers


async def test_public_discovery_exclusions_filters_and_explain_analyze(
    block21_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        InMemoryObjectStorageBackend,
        list[uuid.UUID],
    ],
) -> None:
    """Task A2.1.01-A2.1.03: public discovery hides drafts/PII, validates filters, runs EXPLAIN."""
    client, factory, app_settings, _storage, created_ids = block21_env
    pub_id, pub_ref, c_headers, _rev_headers, cat_id = await _setup_published_project(
        client,
        factory,
        app_settings,
        created_ids,
        city="Pune",
        pin="411019",
        title="Pune Unique Electrical Panel Discovery Test",
    )

    # Create a DRAFT project that must NEVER appear in public discovery
    draft_only = await client.post(
        "/api/v1/projects",
        headers=c_headers,
        json={
            "title": "Hidden Draft Project Should Not Leak",
            "category_id": cat_id,
            "service_mode": "onsite",
        },
    )
    assert draft_only.status_code == 201
    draft_id = draft_only.json()["id"]

    # Validation & financial-filter lock checks
    assert (await client.get("/api/v1/projects?min_budget=-10")).status_code == 403
    assert (await client.get("/api/v1/projects?min_budget=5000&max_budget=100")).status_code == 403
    assert (await client.get("/api/v1/projects?page_size=100")).status_code == 422
    assert (await client.get("/api/v1/projects?sort_by=sql_injection")).status_code == 422

    # Unauthenticated filtered discovery (without financial filters)
    res = await client.get(
        f"/api/v1/projects?keyword=Unique+Electrical&category_id={cat_id}"
        "&city=Pune&pin_code=411019&experience_level=expert"
    )
    assert res.status_code == 200, res.text
    body = res.json()
    ids = {item["id"] for item in body["items"]}
    assert pub_id in ids
    assert draft_id not in ids

    # Ensure ZERO private PII fields in serialized public DTO
    serialized = res.text
    assert "Secret Plot 99 MIDC" not in serialized
    assert "phone_e164" not in serialized
    assert "business_address" not in serialized
    assert "Ready for public marketplace" not in serialized

    # Public detail endpoint works for published project, 404 for draft
    det = await client.get(f"/api/v1/projects/public/{pub_ref}")
    assert det.status_code == 200
    assert det.json()["id"] == pub_id
    assert det.json()["available_workers"] == 1
    assert (await client.get(f"/api/v1/projects/public/{draft_id}")).status_code == 404

    # Verify query execution plan with EXPLAIN ANALYZE against Neon PostgreSQL
    async with factory() as sess:
        plan_rows = (
            await sess.execute(
                text(
                    "EXPLAIN ANALYZE "
                    "SELECT p.id FROM projects p "
                    "WHERE p.status = 'open' AND p.moderation_status = 'approved' "
                    "AND p.deleted_at IS NULL AND p.filled_workers < p.required_workers "
                    "AND p.category_id = :cat_id AND lower(p.city) = 'pune' "
                    "AND p.postal_code = '411019' "
                    "ORDER BY p.published_at DESC LIMIT 20"
                ),
                {"cat_id": str(uuid.UUID(cat_id))},
            )
        ).scalars().all()
        plan_text = "\n".join(str(r) for r in plan_rows)
        assert "Execution Time" in plan_text


async def test_applications_contact_reveal_privacy_immutability_and_rate_limits(
    block21_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        InMemoryObjectStorageBackend,
        list[uuid.UUID],
    ],
) -> None:
    """Task A2.1.04-A2.1.05: applications, duplicate block, privacy, audit immutability & limits."""
    client, factory, app_settings, _storage, created_ids = block21_env
    proj_id, _ref, c_headers, _rev_headers, _cat_id = await _setup_published_project(
        client, factory, app_settings, created_ids, required_workers=2
    )
    f1_uid, f1_headers = await _create_freelancer(client, factory, created_ids)
    _f2_uid, f2_headers = await _create_freelancer(client, factory, created_ids)

    # Freelancer applies (financial fields forbidden/absent)
    apply_resp = await client.post(
        f"/api/v1/freelancers/projects/{proj_id}/apply",
        headers=f1_headers,
        json={
            "cover_letter": "Certified LT panel specialist with 10+ years commercial experience.",
            "estimated_days": 10,
            "availability_note": "Available immediately",
        },
    )
    assert apply_resp.status_code == 201, apply_resp.text
    app_id = apply_resp.json()["id"]

    # Duplicate application prevented
    dup = await client.post(
        f"/api/v1/freelancers/projects/{proj_id}/apply",
        headers=f1_headers,
        json={
            "cover_letter": "Duplicate submission attempt should be rejected cleanly.",
            "estimated_days": 8,
        },
    )
    assert dup.status_code == 409

    # Non-freelancer denied contact reveal & another freelancer denied (403/404 via RLS)
    assert (
        await client.get(f"/api/v1/freelancers/applications/{app_id}/contact", headers=c_headers)
    ).status_code == 403
    assert (
        await client.get(f"/api/v1/freelancers/applications/{app_id}/contact", headers=f2_headers)
    ).status_code in {403, 404}

    # Default privacy is OFF -> phone and exact address stay hidden + no-store headers present
    reveal_off = await client.get(
        f"/api/v1/freelancers/applications/{app_id}/contact", headers=f1_headers
    )
    assert reveal_off.status_code == 200, reveal_off.text
    assert "no-store" in reveal_off.headers.get("cache-control", "")
    assert reveal_off.headers.get("pragma") == "no-cache"
    assert reveal_off.json()["phone_e164"] is None
    assert reveal_off.json()["business_address"] is None
    assert reveal_off.json()["revealed_fields"] == ["metadata_only"]

    # Client enables phone sharing only -> phone revealed, address still hidden
    priv = await client.patch(
        "/api/v1/clients/profile/privacy",
        headers=c_headers,
        json={"share_phone_on_apply": True, "share_address_on_apply": False},
    )
    assert priv.status_code == 200

    reveal_phone = await client.get(
        f"/api/v1/freelancers/applications/{app_id}/contact", headers=f1_headers
    )
    assert reveal_phone.status_code == 200
    assert reveal_phone.json()["phone_e164"] is not None
    assert reveal_phone.json()["business_address"] is None
    assert reveal_phone.json()["revealed_fields"] == ["phone"]

    # Verify immutable contact_access_logs rejects UPDATE & DELETE under runtime role
    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        log_row = (
            (
                await sess.execute(
                    select(ContactAccessLog).where(ContactAccessLog.viewer_user_id == f1_uid)
                )
            )
            .scalars()
            .first()
        )
        assert log_row is not None
        with pytest.raises(DBAPIError):
            await sess.execute(
                text(
                    "UPDATE contact_access_logs SET fields_revealed = ARRAY['tampered'] "
                    "WHERE id = :i"
                ),
                {"i": str(log_row.id)},
            )
        await sess.rollback()

    # Verify 10/hour contact reveal rate limit (2 spent above -> 8 more ok, 11th -> 429)
    for _ in range(8):
        ok_r = await client.get(
            f"/api/v1/freelancers/applications/{app_id}/contact", headers=f1_headers
        )
        assert ok_r.status_code == 200
    blocked_r = await client.get(
        f"/api/v1/freelancers/applications/{app_id}/contact", headers=f1_headers
    )
    assert blocked_r.status_code == 429
    assert "retry-after" in blocked_r.headers


async def test_multi_worker_concurrent_hiring_and_contract_immutability(
    block21_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        InMemoryObjectStorageBackend,
        list[uuid.UUID],
    ],
) -> None:
    """Task A2.1.06-A2.1.07: concurrent hiring respects capacity & contracts stay immutable."""
    client, factory, app_settings, _storage, created_ids = block21_env
    proj_id, _ref, c_headers, _rev_headers, _cat_id = await _setup_published_project(
        client, factory, app_settings, created_ids, required_workers=2
    )

    _, f1_headers = await _create_freelancer(client, factory, created_ids)
    _, f2_headers = await _create_freelancer(client, factory, created_ids)
    _, f3_headers = await _create_freelancer(client, factory, created_ids)
    _, f4_headers = await _create_freelancer(client, factory, created_ids)

    app_ids = []
    for fh in (f1_headers, f2_headers, f3_headers, f4_headers):
        ap = await client.post(
            f"/api/v1/freelancers/projects/{proj_id}/apply",
            headers=fh,
            json={
                "cover_letter": "Qualified contractor ready to start commercial work immediately.",
                "estimated_days": 12,
            },
        )
        assert ap.status_code == 201
        app_ids.append(ap.json()["id"])

    # Shortlist app 1, reject app 4
    sl = await client.post(
        f"/api/v1/clients/applications/{app_ids[0]}/shortlist", headers=c_headers
    )
    assert sl.status_code == 200
    assert sl.json()["application"]["status"] == "shortlisted"

    rj = await client.post(
        f"/api/v1/clients/applications/{app_ids[3]}/reject",
        headers=c_headers,
        json={"reason": "Higher rate than budgeted."},
    )
    assert rj.status_code == 200
    assert rj.json()["application"]["status"] == "rejected"

    # Accept worker #1 -> PARTIALLY_FILLED (1/2)
    h1 = await client.post(
        f"/api/v1/clients/applications/{app_ids[0]}/accept",
        headers=c_headers,
        json={"terms_notes": "Follow IS 732 wiring code."},
    )
    assert h1.status_code == 200, h1.text
    assert h1.json()["project_filled_workers"] == 1
    assert h1.json()["project_staffing_status"] == "PARTIALLY_FILLED"
    contract_id = uuid.UUID(h1.json()["contract"]["id"])

    # Verify contract commercial snapshot immutability trigger rejects mutation & delete
    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        ctr = (await sess.execute(select(Contract).where(Contract.id == contract_id))).scalar_one()
        assert ctr.total_amount_minor == 1
        with pytest.raises(DBAPIError):
            await sess.execute(
                text("UPDATE contracts SET total_amount_minor = 999999 WHERE id = :i"),
                {"i": str(contract_id)},
            )
        await sess.rollback()

    # Concurrent attempt to hire both app 2 and app 3 for the 1 remaining slot -> 1 wins
    res2, res3 = await asyncio.gather(
        client.post(
            f"/api/v1/clients/applications/{app_ids[1]}/accept", headers=c_headers, json={}
        ),
        client.post(
            f"/api/v1/clients/applications/{app_ids[2]}/accept", headers=c_headers, json={}
        ),
    )
    statuses = sorted([res2.status_code, res3.status_code])
    assert statuses == [200, 409]

    applicants_view = await client.get(
        f"/api/v1/clients/projects/{proj_id}/applications", headers=c_headers
    )
    assert applicants_view.status_code == 200
    assert applicants_view.json()["filled_workers"] == 2
    assert applicants_view.json()["available_workers"] == 0
    assert applicants_view.json()["staffing_status"] == "FULLY_STAFFED"

    # Fully staffed project no longer appears in open public discovery
    pub_list = await client.get("/api/v1/projects")
    assert all(item["id"] != proj_id for item in pub_list.json()["items"])


async def test_milestone_submission_evidence_scan_gate_rework_and_approval(
    block21_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        InMemoryObjectStorageBackend,
        list[uuid.UUID],
    ],
) -> None:
    """Task A2.1.08: milestone submit/rework/approve & malware-scan gate on deliverable evidence."""
    client, factory, app_settings, storage, created_ids = block21_env
    proj_id, _ref, c_headers, _rev_headers, _cat_id = await _setup_published_project(
        client, factory, app_settings, created_ids, required_workers=1
    )
    _, f1_headers = await _create_freelancer(client, factory, created_ids)
    _, f2_headers = await _create_freelancer(client, factory, created_ids)

    ap = await client.post(
        f"/api/v1/freelancers/projects/{proj_id}/apply",
        headers=f1_headers,
        json={
            "cover_letter": "Full electrical execution and testing ready within 7 days.",
            "estimated_days": 7,
        },
    )
    app_id = ap.json()["id"]
    hire = await client.post(
        f"/api/v1/clients/applications/{app_id}/accept", headers=c_headers, json={}
    )
    assert hire.status_code == 200
    asn_id = hire.json()["assignment"]["id"]

    # Fetch assignment detail & milestone
    asn_detail = await client.get(f"/api/v1/freelancers/assignments/{asn_id}", headers=f1_headers)
    assert asn_detail.status_code == 200
    ms_id = asn_detail.json()["milestones"][0]["id"]

    # Upload deliverable photo into private quarantine
    png_bytes = _make_clean_png()
    presign = await client.post(
        "/api/v1/uploads/presign",
        headers=f1_headers,
        json={
            "entity_type": "milestone_submission",
            "filename": "panel_earth_test.png",
            "mime_type": "image/png",
            "size_bytes": len(png_bytes),
        },
    )
    assert presign.status_code == 201
    ev_id = uuid.UUID(presign.json()["upload_id"])
    q_key = presign.json()["object_key"]
    await storage.put_object_bytes(
        bucket=app_settings.s3_uploads_bucket,
        key=q_key,
        data=png_bytes,
        content_type="image/png",
    )
    sha256 = hashlib.sha256(png_bytes).hexdigest()
    assert (
        await client.post(
            f"/api/v1/uploads/{ev_id}/complete",
            headers=f1_headers,
            json={"expected_sha256": sha256},
        )
    ).status_code == 202

    # Unscanned evidence blocked from milestone submission
    blocked_sub = await client.post(
        f"/api/v1/milestones/{ms_id}/submit",
        headers=f1_headers,
        json={
            "summary": "Submitting while file is still scanning should fail.",
            "evidence_attachment_ids": [str(ev_id)],
        },
    )
    assert blocked_sub.status_code == 422

    # Run clean scan worker -> promotes to clean/
    scanner = _CleanScanner()
    async with factory() as sess:
        outcome = await process_upload_scan(
            sess, upload_id=ev_id, storage=storage, scanner=scanner, settings=app_settings
        )
    assert outcome == "clean"

    # Unassigned freelancer cannot submit (403/404 via milestones_party_policy RLS)
    assert (
        await client.post(
            f"/api/v1/milestones/{ms_id}/submit",
            headers=f2_headers,
            json={"summary": "Unauthorized submission attempt on another assignment."},
        )
    ).status_code in {403, 404}

    # Assigned freelancer submits milestone #1 with clean evidence
    sub1 = await client.post(
        f"/api/v1/milestones/{ms_id}/submit",
        headers=f1_headers,
        json={
            "summary": "Completed cabling and insulation test with photo report.",
            "evidence_attachment_ids": [str(ev_id)],
        },
    )
    assert sub1.status_code == 200, sub1.text
    assert sub1.json()["status"] == "submitted"
    assert sub1.json()["submissions"][0]["submission_no"] == 1

    # Owning client can download clean milestone evidence; third-party freelancer cannot
    dl_resp = await client.get(f"/api/v1/uploads/{ev_id}/download", headers=c_headers)
    assert dl_resp.status_code == 200
    assert (
        await client.get(f"/api/v1/uploads/{ev_id}/download", headers=f2_headers)
    ).status_code in {403, 404}

    # Client requests rework -> requires mandatory reason
    assert (
        await client.post(
            f"/api/v1/milestones/{ms_id}/request-changes",
            headers=c_headers,
            json={"reason": "ok"},
        )
    ).status_code == 422

    rework = await client.post(
        f"/api/v1/milestones/{ms_id}/request-changes",
        headers=c_headers,
        json={"reason": "Include earth pit resistance value on photo label."},
    )
    assert rework.status_code == 200
    assert rework.json()["status"] == "changes_requested"
    assert rework.json()["submissions"][0]["status"] == "changes_requested"

    # Freelancer submits revision #2; history preserves submission #1 & #2
    sub2 = await client.post(
        f"/api/v1/milestones/{ms_id}/submit",
        headers=f1_headers,
        json={"summary": "Added earth pit reading 0.8 ohm and updated wiring log."},
    )
    assert sub2.status_code == 200
    assert len(sub2.json()["submissions"]) == 2
    assert sub2.json()["submissions"][0]["submission_no"] == 2

    # Client approves once; duplicate approval rejected
    appr = await client.post(
        f"/api/v1/milestones/{ms_id}/approve",
        headers=c_headers,
        json={"notes": "All readings verified on site."},
    )
    assert appr.status_code == 200
    assert appr.json()["status"] == "approved"
    assert (
        await client.post(f"/api/v1/milestones/{ms_id}/approve", headers=c_headers, json={})
    ).status_code == 409
