"""Phase 2 tests for S3 quarantine uploads, ClamAV/EICAR, EXIF strip, moderation & Task A3.10."""

import hashlib
import uuid
from collections.abc import AsyncIterator
from datetime import date
from io import BytesIO

import fakeredis.aioredis
import pyotp
import pytest
from app.core.config import Settings
from app.core.jwt import generate_rsa_keypair
from app.core.mfa import encrypt_totp_secret, generate_mfa_encryption_key, generate_totp_secret
from app.core.security import hash_password
from app.db.session import create_engine_from_settings, get_db_session
from app.main import create_app
from app.models.identity import User
from app.models.marketplace import DocumentAttachment
from app.models.rbac_audit import AdminRole, AuditLog, UserAdminRole
from app.services.seed_service import seed_initial_categories, seed_rbac_roles_and_permissions
from app.services.storage_service import InMemoryObjectStorageBackend
from app.workers.upload_scan_worker import ScanVerdict, process_upload_scan
from httpx import ASGITransport, AsyncClient
from PIL import Image
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

EICAR_BYTES = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"


class _DeterministicTestScanner:
    """Test double simulating ClamAV signature detection and transient outage behavior."""

    def __init__(self) -> None:
        self.fail_next = False
        self.scanned_count = 0

    async def scan_bytes(self, data: bytes) -> ScanVerdict:
        self.scanned_count += 1
        if self.fail_next:
            self.fail_next = False
            return ScanVerdict(
                clean=False,
                transient_error=True,
                detail="Simulated ClamAV timeout.",
            )
        if b"EICAR-STANDARD-ANTIVIRUS-TEST-FILE" in data:
            return ScanVerdict(
                clean=False,
                signature="Eicar-Signature",
                detail="Infected object quarantined: Eicar-Signature",
            )
        return ScanVerdict(clean=True, detail="OK")


def _make_jpeg_with_exif() -> bytes:
    img = Image.new("RGB", (64, 64), color=(8, 30, 54))
    exif = img.getexif()
    exif[0x010F] = "SecretCameraMake"
    exif[0x0110] = "SecretGPSModel"
    buf = BytesIO()
    img.save(buf, format="JPEG", exif=exif)
    return buf.getvalue()


def _make_valid_pdf() -> bytes:
    return b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n"


async def _login_actor(
    client: AsyncClient, *, email: str, password: str, totp_secret: str | None = None
) -> dict[str, str]:
    client.cookies.clear()
    resp = await client.post("/api/v1/auth/login", json={"identifier": email, "password": password})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    token = body["access_token"]
    csrf = body["csrf_token"]

    if body.get("mfa_required") and totp_secret:
        code = pyotp.TOTP(totp_secret).now()
        mfa_resp = await client.post(
            "/api/v1/auth/admin/mfa/challenge",
            headers={"Authorization": f"Bearer {token}", "Origin": "http://localhost:3000"},
            json={"code": code},
        )
        assert mfa_resp.status_code == 200, mfa_resp.text
        token = mfa_resp.json()["access_token"]

    client.cookies.clear()
    return {
        "Authorization": f"Bearer {token}",
        "X-CSRF-Token": csrf,
        "Cookie": f"vorksy_csrf_token={csrf}",
        "Origin": "http://localhost:3000",
    }


@pytest.fixture
async def phase2_b13_env() -> AsyncIterator[
    tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        InMemoryObjectStorageBackend,
        _DeterministicTestScanner,
        list[uuid.UUID],
    ]
]:
    base_settings = Settings()
    if not base_settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be configured.")

    priv_pem, pub_pem = generate_rsa_keypair()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-b13-p2",
            "mfa_encryption_key": generate_mfa_encryption_key(),
            "hibp_enabled": False,
            "redis_required": True,
            "login_ip_limit_count": 50,
            "otp_phone_limit_count": 30,
        }
    )

    engine = create_engine_from_settings(app_settings)
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    fake_redis = fakeredis.aioredis.FakeRedis(decode_responses=True)
    storage = InMemoryObjectStorageBackend()
    scanner = _DeterministicTestScanner()
    queued_uploads: list[uuid.UUID] = []

    app = create_app(custom_settings=app_settings)
    app.state.db_engine = engine
    app.state.redis_client = fake_redis
    app.state.storage_backend = storage
    app.state.upload_scan_dispatcher = queued_uploads.append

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
        await sess.commit()

    created_user_ids: list[uuid.UUID] = []
    transport = ASGITransport(app=app)
    async with AsyncClient(
        transport=transport,
        base_url="http://testserver",
        headers={"Origin": "http://localhost:3000"},
    ) as client:
        try:
            yield client, factory, app_settings, storage, scanner, created_user_ids
        finally:
            await fake_redis.aclose()
            await engine.dispose()
            if base_settings.test_migration_database_url and created_user_ids:
                mig_settings = app_settings.model_copy(
                    update={"database_url": base_settings.test_migration_database_url}
                )
                mig_engine = create_engine_from_settings(mig_settings)
                async with mig_engine.begin() as conn:
                    for uid in created_user_ids:
                        await conn.execute(
                            text(
                                "DELETE FROM project_moderation_actions WHERE project_id IN "
                                "(SELECT id FROM projects WHERE client_id IN "
                                "(SELECT id FROM client_profiles WHERE user_id = :u))"
                            ),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text(
                                "DELETE FROM projects WHERE client_id IN "
                                "(SELECT id FROM client_profiles WHERE user_id = :u)"
                            ),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text("DELETE FROM document_attachments WHERE uploader_user_id = :u"),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text("DELETE FROM client_profiles WHERE user_id = :u"),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text("DELETE FROM freelancer_profiles WHERE user_id = :u"),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text("DELETE FROM user_admin_roles WHERE user_id = :u"),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text("DELETE FROM user_sessions WHERE user_id = :u"),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text("DELETE FROM password_history WHERE user_id = :u"),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text(
                                "UPDATE users SET status = 'deactivated', deleted_at = now() "
                                "WHERE id = :u"
                            ),
                            {"u": str(uid)},
                        )
                await mig_engine.dispose()


async def _seed_user(
    factory: async_sessionmaker[AsyncSession],
    app_settings: Settings,
    *,
    account_type: str,
    created_ids: list[uuid.UUID],
    admin_role_code: str | None = None,
) -> tuple[uuid.UUID, str, str | None]:
    suffix = uuid.uuid4().hex[:8]
    email = f"b13p2-{account_type}-{suffix}@example.com"
    phone = f"+9197{int(suffix, 16) % 100000000:08d}"
    pw_hash = hash_password("Vorksy#Phase2Strong2026!")
    totp_secret: str | None = None

    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
        user = User(
            email=email,
            phone_e164=phone,
            password_hash=pw_hash,
            account_type=account_type,
            full_name=f"B13 {account_type.title()} {suffix}",
            status="active",
        )
        if account_type == "admin":
            totp_secret = generate_totp_secret()
            user.mfa_enabled = True
            user.mfa_secret_encrypted = encrypt_totp_secret(totp_secret, app_settings)
        sess.add(user)
        await sess.flush()
        created_ids.append(user.id)

        if admin_role_code:
            role_id = (
                await sess.execute(select(AdminRole.id).where(AdminRole.code == admin_role_code))
            ).scalar_one()
            sess.add(UserAdminRole(user_id=user.id, role_id=role_id))
        await sess.commit()
        return user.id, email, totp_secret


async def test_upload_quarantine_eicar_spoof_fail_closed_and_exif_strip(
    phase2_b13_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        InMemoryObjectStorageBackend,
        _DeterministicTestScanner,
        list[uuid.UUID],
    ],
) -> None:
    """Verify quarantine isolation, EICAR block, fail-closed timeout, and EXIF strip."""
    client, factory, app_settings, storage, scanner, created_ids = phase2_b13_env
    _, c_email, _ = await _seed_user(
        factory, app_settings, account_type="client", created_ids=created_ids
    )
    _, other_email, _ = await _seed_user(
        factory, app_settings, account_type="client", created_ids=created_ids
    )
    c_headers = await _login_actor(client, email=c_email, password="Vorksy#Phase2Strong2026!")
    other_headers = await _login_actor(
        client, email=other_email, password="Vorksy#Phase2Strong2026!"
    )

    # Reject extension mismatch on presign
    bad_ext = await client.post(
        "/api/v1/uploads/presign",
        headers=c_headers,
        json={
            "entity_type": "project",
            "filename": "malware.exe",
            "mime_type": "image/png",
            "size_bytes": 1024,
        },
    )
    assert bad_ext.status_code == 422

    # 1. Valid JPEG with EXIF -> quarantine -> scan clean -> EXIF stripped & clean/ promoted
    jpeg_bytes = _make_jpeg_with_exif()
    assert b"SecretCameraMake" in jpeg_bytes

    p1 = await client.post(
        "/api/v1/uploads/presign",
        headers=c_headers,
        json={
            "entity_type": "project",
            "filename": "../evil path/Floor Plan (1).jpg",
            "mime_type": "image/jpeg",
            "size_bytes": len(jpeg_bytes),
        },
    )
    assert p1.status_code == 201, p1.text
    u1_id = uuid.UUID(p1.json()["upload_id"])
    u1_key = p1.json()["object_key"]
    assert u1_key.startswith("quarantine/")
    assert ".." not in u1_key

    # Download blocked while pending
    assert (
        await client.get(f"/api/v1/uploads/{u1_id}/download", headers=c_headers)
    ).status_code == 403

    await storage.put_object_bytes(
        bucket=app_settings.s3_uploads_bucket,
        key=u1_key,
        data=jpeg_bytes,
        content_type="image/jpeg",
    )
    comp1 = await client.post(
        f"/api/v1/uploads/{u1_id}/complete",
        headers=c_headers,
        json={"expected_sha256": hashlib.sha256(jpeg_bytes).hexdigest()},
    )
    assert comp1.status_code == 202
    assert comp1.json()["scan_status"] == "scanning"
    # Download still blocked while scanning
    assert (
        await client.get(f"/api/v1/uploads/{u1_id}/download", headers=c_headers)
    ).status_code == 403

    async with factory() as sess:
        outcome = await process_upload_scan(
            sess, upload_id=u1_id, storage=storage, scanner=scanner, settings=app_settings
        )
    assert outcome == "clean"
    assert not storage.has_object(bucket=app_settings.s3_uploads_bucket, key=u1_key)

    st1 = await client.get(f"/api/v1/uploads/{u1_id}/status", headers=c_headers)
    assert st1.status_code == 200
    assert st1.json()["scan_status"] == "clean"
    assert st1.json()["is_downloadable"] is True
    assert st1.json()["width"] == 64

    # Verify EXIF metadata removed from clean object
    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        att = (
            await sess.execute(select(DocumentAttachment).where(DocumentAttachment.id == u1_id))
        ).scalar_one()
        assert att.clean_key and att.clean_key.startswith("clean/")
        sanitized_bytes = await storage.get_object_bytes(
            bucket=app_settings.s3_uploads_bucket, key=att.clean_key
        )
    assert b"SecretCameraMake" not in sanitized_bytes
    assert len(Image.open(BytesIO(sanitized_bytes)).getexif()) == 0

    # Owner can download clean file; other client cannot
    dl_ok = await client.get(f"/api/v1/uploads/{u1_id}/download", headers=c_headers)
    assert dl_ok.status_code == 200
    assert "clean/" in dl_ok.json()["download_url"]
    assert (
        await client.get(f"/api/v1/uploads/{u1_id}/download", headers=other_headers)
    ).status_code in {
        403,
        404,
    }

    # 2. EICAR test virus -> rejected/ isolation & infected state
    p_eicar = await client.post(
        "/api/v1/uploads/presign",
        headers=c_headers,
        json={
            "entity_type": "project",
            "filename": "eicar.pdf",
            "mime_type": "application/pdf",
            "size_bytes": len(EICAR_BYTES),
        },
    )
    assert p_eicar.status_code == 201
    eicar_id = uuid.UUID(p_eicar.json()["upload_id"])
    eicar_key = p_eicar.json()["object_key"]
    await storage.put_object_bytes(
        bucket=app_settings.s3_uploads_bucket,
        key=eicar_key,
        data=EICAR_BYTES,
        content_type="application/pdf",
    )
    assert (
        await client.post(f"/api/v1/uploads/{eicar_id}/complete", headers=c_headers)
    ).status_code == 202

    async with factory() as sess:
        outcome_eicar = await process_upload_scan(
            sess, upload_id=eicar_id, storage=storage, scanner=scanner, settings=app_settings
        )
    assert outcome_eicar == "infected"
    assert not storage.has_object(bucket=app_settings.s3_uploads_bucket, key=eicar_key)
    st_eicar = await client.get(f"/api/v1/uploads/{eicar_id}/status", headers=c_headers)
    assert st_eicar.json()["scan_status"] == "infected"
    assert st_eicar.json()["is_downloadable"] is False
    assert (
        await client.get(f"/api/v1/uploads/{eicar_id}/download", headers=c_headers)
    ).status_code == 403

    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        inf_log = (
            await sess.execute(
                select(AuditLog).where(
                    AuditLog.entity_id == eicar_id,
                    AuditLog.action == "upload.infected_rejected",
                )
            )
        ).scalar_one_or_none()
        assert inf_log is not None
        assert inf_log.reason == "Eicar-Signature"

    # 3. Scanner failure (timeout/unavailable) MUST fail closed (NEVER 'clean')
    pdf_bytes = _make_valid_pdf()
    p_fail = await client.post(
        "/api/v1/uploads/presign",
        headers=c_headers,
        json={
            "entity_type": "project",
            "filename": "spec.pdf",
            "mime_type": "application/pdf",
            "size_bytes": len(pdf_bytes),
        },
    )
    fail_id = uuid.UUID(p_fail.json()["upload_id"])
    await storage.put_object_bytes(
        bucket=app_settings.s3_uploads_bucket,
        key=p_fail.json()["object_key"],
        data=pdf_bytes,
        content_type="application/pdf",
    )
    await client.post(f"/api/v1/uploads/{fail_id}/complete", headers=c_headers)

    scanner.fail_next = True
    async with factory() as sess:
        outcome_fail = await process_upload_scan(
            sess, upload_id=fail_id, storage=storage, scanner=scanner, settings=app_settings
        )
    assert outcome_fail == "failed"
    assert (
        await client.get(f"/api/v1/uploads/{fail_id}/download", headers=c_headers)
    ).status_code == 403

    # 4. Spoofed binary masquerading as PNG -> failed
    p_spoof = await client.post(
        "/api/v1/uploads/presign",
        headers=c_headers,
        json={
            "entity_type": "project",
            "filename": "fake.png",
            "mime_type": "image/png",
            "size_bytes": 128,
        },
    )
    spoof_id = uuid.UUID(p_spoof.json()["upload_id"])
    await storage.put_object_bytes(
        bucket=app_settings.s3_uploads_bucket,
        key=p_spoof.json()["object_key"],
        data=b"MZ\x90\x00ThisIsAnExecutableNotAPngImage" * 3,
        content_type="image/png",
    )
    await client.post(f"/api/v1/uploads/{spoof_id}/complete", headers=c_headers)
    async with factory() as sess:
        outcome_spoof = await process_upload_scan(
            sess, upload_id=spoof_id, storage=storage, scanner=scanner, settings=app_settings
        )
    assert outcome_spoof == "failed"
    assert (
        await client.get(f"/api/v1/uploads/{spoof_id}/download", headers=c_headers)
    ).status_code == 403


async def test_task_a310_end_to_end_project_upload_review_publish_and_br001(
    phase2_b13_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        InMemoryObjectStorageBackend,
        _DeterministicTestScanner,
        list[uuid.UUID],
    ],
) -> None:
    """Execute complete Task A3.10 client->profile->8-step->scan->review->PUBLISHED->BR001."""
    client, factory, app_settings, storage, scanner, created_ids = phase2_b13_env
    _, c_email, _ = await _seed_user(
        factory, app_settings, account_type="client", created_ids=created_ids
    )
    _, f_email, _ = await _seed_user(
        factory, app_settings, account_type="freelancer", created_ids=created_ids
    )
    _, rev_email, rev_totp = await _seed_user(
        factory,
        app_settings,
        account_type="admin",
        created_ids=created_ids,
        admin_role_code="project_reviewer",
    )
    _, sup_email, sup_totp = await _seed_user(
        factory,
        app_settings,
        account_type="admin",
        created_ids=created_ids,
        admin_role_code="support_manager",
    )

    c_headers = await _login_actor(client, email=c_email, password="Vorksy#Phase2Strong2026!")
    f_headers = await _login_actor(client, email=f_email, password="Vorksy#Phase2Strong2026!")
    rev_headers = await _login_actor(
        client, email=rev_email, password="Vorksy#Phase2Strong2026!", totp_secret=rev_totp
    )
    sup_headers = await _login_actor(
        client, email=sup_email, password="Vorksy#Phase2Strong2026!", totp_secret=sup_totp
    )

    # Create client profile & privacy
    assert (
        await client.post(
            "/api/v1/clients/profile",
            headers=c_headers,
            json={
                "display_name": "E2E Infra Builders",
                "city": "Mumbai",
                "region_state": "Maharashtra",
                "postal_code": "400001",
            },
        )
    ).status_code == 201
    assert (
        await client.patch(
            "/api/v1/clients/profile/privacy",
            headers=c_headers,
            json={"share_phone_on_apply": False, "share_address_on_apply": False},
        )
    ).status_code == 200

    cat_id = (await client.get("/api/v1/categories")).json()[0]["id"]
    draft = (
        await client.post(
            "/api/v1/projects",
            headers=c_headers,
            json={
                "title": "Industrial Sub-Panel Installation",
                "category_id": cat_id,
                "service_mode": "onsite",
            },
        )
    ).json()
    project_id = draft["id"]
    ver = draft["version"]

    # Steps 1..6
    for s_no, payload in [
        (
            1,
            {
                "title": "Industrial Sub-Panel Installation",
                "category_id": cat_id,
                "service_mode": "onsite",
            },
        ),
        (
            2,
            {
                "description": "Install and commission 400A industrial sub-panel with earth pit.",
                "scope_of_work": "Supply copper busbar, MCCBs, and test megOhm insulation.",
            },
        ),
        (
            3,
            {
                "country_code": "IN",
                "address_line": "Plot 14, Andheri MIDC",
                "city": "Mumbai",
                "region_state": "Maharashtra",
                "postal_code": "400093",
                "location_confirmed": True,
            },
        ),
        (
            4,
            {
                "estimated_start_date": date(2027, 2, 1).isoformat(),
            },
        ),
        (5, {"required_skills": ["Electrical Panels", "Earthing"], "experience_level": "expert"}),
        (
            6,
            {
                "milestones": [
                    {"title": "Material & Mounting", "sequence_no": 1},
                    {"title": "Commissioning Sign-off", "sequence_no": 2},
                ]
            },
        ),
    ]:
        r = await client.patch(
            f"/api/v1/projects/{project_id}/steps/{s_no}",
            headers=c_headers,
            json={**payload, "expected_version": ver},
        )
        assert r.status_code == 200, r.text
        ver = r.json()["version"]

    # Upload clean PDF attachment and link in Step 7 (while pending first -> verify submit blocks!)
    pdf_bytes = _make_valid_pdf()
    presign_pdf = (
        await client.post(
            "/api/v1/uploads/presign",
            headers=c_headers,
            json={
                "entity_type": "project",
                "entity_id": project_id,
                "filename": "wiring-blueprint.pdf",
                "mime_type": "application/pdf",
                "size_bytes": len(pdf_bytes),
            },
        )
    ).json()
    att_id = uuid.UUID(presign_pdf["upload_id"])

    r7 = await client.patch(
        f"/api/v1/projects/{project_id}/steps/7",
        headers=c_headers,
        json={"attachment_ids": [str(att_id)], "expected_version": ver},
    )
    assert r7.status_code == 200
    ver = r7.json()["version"]

    r8 = await client.patch(
        f"/api/v1/projects/{project_id}/steps/8",
        headers=c_headers,
        json={"privacy_acknowledged": True, "terms_acknowledged": True, "expected_version": ver},
    )
    assert r8.status_code == 200
    ver = r8.json()["version"]

    # Cannot submit before attachment passes scan
    blocked_sub = await client.post(
        f"/api/v1/projects/{project_id}/submit",
        headers=c_headers,
        json={"expected_version": ver},
    )
    assert blocked_sub.status_code == 422

    # Upload bytes -> complete -> ClamAV clean
    await storage.put_object_bytes(
        bucket=app_settings.s3_uploads_bucket,
        key=presign_pdf["object_key"],
        data=pdf_bytes,
        content_type="application/pdf",
    )
    await client.post(f"/api/v1/uploads/{att_id}/complete", headers=c_headers)
    async with factory() as sess:
        assert (
            await process_upload_scan(
                sess, upload_id=att_id, storage=storage, scanner=scanner, settings=app_settings
            )
            == "clean"
        )

    # Submit now succeeds -> UNDER_REVIEW
    submitted = await client.post(
        f"/api/v1/projects/{project_id}/submit",
        headers=c_headers,
        json={"expected_version": ver},
    )
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["lifecycle_status"] == "UNDER_REVIEW"
    ver = submitted.json()["version"]

    # Category detail endpoint works
    cat_detail = await client.get(f"/api/v1/categories/{cat_id}")
    assert cat_detail.status_code == 200
    assert cat_detail.json()["id"] == cat_id
    assert (
        await client.get(f"/api/v1/categories/{uuid.uuid4()}")
    ).status_code == 404

    # Support Manager (lacks projects:moderate) and client blocked from moderation routes
    assert (
        await client.get("/api/v1/admin/projects/pending", headers=sup_headers)
    ).status_code == 403
    assert (
        await client.get("/api/v1/admin/projects/pending", headers=c_headers)
    ).status_code == 403
    assert (
        await client.get("/api/v1/admin/overview", headers=c_headers)
    ).status_code == 403
    assert (
        await client.get("/api/v1/admin/audit-logs", headers=c_headers)
    ).status_code == 403

    # Admin overview returns SLA summary & oldest pending projects
    overview = await client.get("/api/v1/admin/overview", headers=rev_headers)
    assert overview.status_code == 200
    assert overview.json()["counts_by_status"]["UNDER_REVIEW"] >= 1
    assert any(item["id"] == project_id for item in overview.json()["oldest_pending_projects"])

    # Project Reviewer lists queue & inspects 8-step project
    queue = await client.get("/api/v1/admin/projects/pending", headers=rev_headers)
    assert queue.status_code == 200
    assert any(
        item["id"] == project_id and item["all_attachments_clean"] for item in queue.json()["items"]
    )

    inspected = await client.get(f"/api/v1/admin/projects/{project_id}", headers=rev_headers)
    assert inspected.status_code == 200
    assert inspected.json()["attachments"][0]["is_downloadable"] is True
    assert (
        await client.get(f"/api/v1/uploads/{att_id}/download", headers=rev_headers)
    ).status_code == 200

    # Approve project -> PUBLISHED
    approved = await client.post(
        f"/api/v1/admin/projects/{project_id}/approve",
        headers=rev_headers,
        json={"notes": "Scope, milestones, and blueprint verified clean.", "expected_version": ver},
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["lifecycle_status"] == "PUBLISHED"

    # Verify freelancer can access clean published project attachment download
    assert (
        await client.get(f"/api/v1/uploads/{att_id}/download", headers=f_headers)
    ).status_code == 200

    # Audit & moderation history recorded
    hist = await client.get(f"/api/v1/admin/projects/{project_id}/history", headers=rev_headers)
    assert hist.status_code == 200
    assert len(hist.json()["moderation_actions"]) == 1
    assert hist.json()["moderation_actions"][0]["decision"] == "approved"
    assert any(ev["action"] == "project.approved" for ev in hist.json()["audit_events"])

    # BR-001: Material edit after publication reverts to UNDER_REVIEW
    re_edit = await client.put(
        f"/api/v1/projects/{project_id}",
        headers=c_headers,
        json={"title": "Updated 630A Industrial Sub-Panel Installation"},
    )
    assert re_edit.status_code == 200
    assert re_edit.json()["lifecycle_status"] == "UNDER_REVIEW"
    assert re_edit.json()["reverted_to_review"] is True

    # Test request-changes validation (missing/short reason rejected) & rejection flow
    assert (
        await client.post(
            f"/api/v1/admin/projects/{project_id}/request-changes",
            headers=rev_headers,
            json={"reason_code": "SCOPE", "notes": "short"},
        )
    ).status_code == 422

    req_changes = await client.post(
        f"/api/v1/admin/projects/{project_id}/request-changes",
        headers=rev_headers,
        json={
            "reason_code": "CLARIFY_SCOPE",
            "notes": "Specify switchgear short-circuit kA rating in Step 2.",
            "change_items": ["Add kA fault rating"],
        },
    )
    assert req_changes.status_code == 200
    assert req_changes.json()["lifecycle_status"] == "CHANGES_REQUESTED"

    # Client resubmits -> UNDER_REVIEW -> reviewer rejects with mandatory reason
    resub = await client.post(f"/api/v1/projects/{project_id}/submit", headers=c_headers)
    assert resub.status_code == 200
    assert resub.json()["lifecycle_status"] == "UNDER_REVIEW"

    rejected = await client.post(
        f"/api/v1/admin/projects/{project_id}/reject",
        headers=rev_headers,
        json={
            "reason_code": "COMPLIANCE_FAIL",
            "notes": "Site electrical compliance clearance was withdrawn.",
        },
    )
    assert rejected.status_code == 200
    assert rejected.json()["lifecycle_status"] == "REJECTED"

    # Authorized admin audit-logs endpoint enforces scoped RBAC
    audit_ok = await client.get(
        f"/api/v1/admin/audit-logs?entity_type=project&entity_id={project_id}",
        headers=rev_headers,
    )
    assert audit_ok.status_code == 200, audit_ok.text
    audit_body = audit_ok.json()
    assert audit_body["allowed_scopes"] == ["audit:read_projects"]
    assert any(ev["action"] == "project.rejected" for ev in audit_body["items"])

    # Out-of-scope audit entity_type is denied for Project Reviewer & Support Manager
    assert (
        await client.get("/api/v1/admin/audit-logs?entity_type=payment", headers=rev_headers)
    ).status_code == 403
    assert (
        await client.get("/api/v1/admin/audit-logs?entity_type=project", headers=sup_headers)
    ).status_code == 403
    sup_audit = await client.get("/api/v1/admin/audit-logs", headers=sup_headers)
    assert sup_audit.status_code == 200
    assert sup_audit.json()["allowed_scopes"] == ["audit:read_support"]


@pytest.mark.asyncio
async def test_reviewer_assignment_and_server_pillow_watermark_pipeline(
    phase2_b13_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        InMemoryObjectStorageBackend,
        _DeterministicTestScanner,
        list[uuid.UUID],
    ],
    tmp_path: pytest.TempPathFactory,
) -> None:
    """Verify B7-25 reviewer assignment endpoint & B8-03..B8-06 Pillow watermark pipeline."""
    from pathlib import Path

    from app.services.watermark_service import apply_project_watermarks

    client, factory, app_settings, storage, scanner, created_ids = phase2_b13_env

    # 1. Verify Pillow watermarking on RGB image (VORKSY bottom-right, Electrical bottom-left)
    base_img = Image.new("RGB", (600, 400), color=(240, 240, 240))
    buf = BytesIO()
    base_img.save(buf, format="PNG")
    raw_png = buf.getvalue()

    wm_media = apply_project_watermarks(
        raw_png, mime_type="image/png", category_slug="media-production"
    )
    assert wm_media.watermark_applied is True
    assert wm_media.sponsor_co_branded is False
    out_media = Image.open(BytesIO(wm_media.data))
    assert out_media.getpixel((560, 380))[:3] != (240, 240, 240)
    assert out_media.getpixel((20, 380))[:3] == (240, 240, 240)

    tmp_sponsor = Path(str(tmp_path)) / "tmp_vinay.png"
    Image.new("RGBA", (200, 60), color=(15, 118, 110, 220)).save(tmp_sponsor, format="PNG")
    wm_elec = apply_project_watermarks(
        raw_png,
        mime_type="image/png",
        category_slug="electrical",
        sponsor_watermark_path=tmp_sponsor,
    )
    assert wm_elec.watermark_applied is True
    assert wm_elec.sponsor_co_branded is True
    out_elec = Image.open(BytesIO(wm_elec.data))
    assert out_elec.getpixel((560, 380))[:3] != (240, 240, 240)
    assert out_elec.getpixel((30, 370))[:3] != (240, 240, 240)

    # 2. Seed client + reviewer + support admin for B7-25 & processed-preview verification
    _, c_email, _ = await _seed_user(
        factory, app_settings, account_type="client", created_ids=created_ids
    )
    rev_id, rev_email, rev_totp = await _seed_user(
        factory,
        app_settings,
        account_type="admin",
        created_ids=created_ids,
        admin_role_code="project_reviewer",
    )
    _, sup_email, sup_totp = await _seed_user(
        factory,
        app_settings,
        account_type="admin",
        created_ids=created_ids,
        admin_role_code="support_manager",
    )

    c_headers = await _login_actor(client, email=c_email, password="Vorksy#Phase2Strong2026!")
    rev_headers = await _login_actor(
        client, email=rev_email, password="Vorksy#Phase2Strong2026!", totp_secret=rev_totp
    )
    sup_headers = await _login_actor(
        client, email=sup_email, password="Vorksy#Phase2Strong2026!", totp_secret=sup_totp
    )

    assert (
        await client.post(
            "/api/v1/clients/profile",
            headers=c_headers,
            json={
                "display_name": "Watermark Builders",
                "city": "Bengaluru",
                "region_state": "Karnataka",
                "postal_code": "560001",
            },
        )
    ).status_code == 201

    cats = (await client.get("/api/v1/categories")).json()
    elec_cat = next(c for c in cats if c["slug"] == "electrical")
    draft = await client.post(
        "/api/v1/projects",
        headers=c_headers,
        json={
            "title": "Watermarked Electrical Switchgear Check",
            "category_id": elec_cat["id"],
            "service_mode": "onsite",
        },
    )
    assert draft.status_code == 201, draft.text
    project_id = draft.json()["id"]

    # Presign + upload bytes + complete + process scan -> creates processed/ watermarked derivative
    hi_buf = BytesIO()
    Image.new("RGB", (400, 300), color=(230, 235, 240)).save(hi_buf, format="JPEG")
    hi_jpeg = hi_buf.getvalue()
    pre = await client.post(
        "/api/v1/uploads/presign",
        headers=c_headers,
        json={
            "entity_type": "project",
            "entity_id": project_id,
            "filename": "switchboard.jpg",
            "mime_type": "image/jpeg",
            "size_bytes": len(hi_jpeg),
        },
    )
    assert pre.status_code == 201, pre.text
    up_id = uuid.UUID(pre.json()["upload_id"])
    await storage.put_object_bytes(
        bucket=app_settings.s3_uploads_bucket,
        key=pre.json()["object_key"],
        data=hi_jpeg,
        content_type="image/jpeg",
    )

    comp = await client.post(
        f"/api/v1/uploads/{up_id}/complete",
        headers=c_headers,
        json={"expected_sha256": hashlib.sha256(hi_jpeg).hexdigest()},
    )
    assert comp.status_code == 202, comp.text

    async with factory() as sess:
        outcome = await process_upload_scan(
            sess,
            upload_id=up_id,
            storage=storage,
            scanner=scanner,
            settings=app_settings,
        )
    assert outcome == "clean"

    st_res = await client.get(f"/api/v1/uploads/{up_id}/status", headers=c_headers)
    assert st_res.status_code == 200
    assert st_res.json()["scan_status"] == "clean"
    assert st_res.json()["watermark_applied"] is True
    assert st_res.json()["processed_preview_available"] is True

    proc_res = await client.get(f"/api/v1/uploads/{up_id}/processed", headers=c_headers)
    assert proc_res.status_code == 200, proc_res.text
    assert "processed/" in proc_res.json()["download_url"]

    # Support manager lacking projects:moderate cannot claim review; Project Reviewer can
    assert (
        await client.post(f"/api/v1/admin/projects/{project_id}/assign", headers=sup_headers)
    ).status_code == 403
    assigned = await client.post(
        f"/api/v1/admin/projects/{project_id}/assign",
        headers=rev_headers,
        json={},
    )
    assert assigned.status_code == 200, assigned.text
    assert assigned.json()["assigned_reviewer_id"] == str(rev_id)
    assert assigned.json()["assigned_reviewer_name"] is not None
    assert assigned.json()["assigned_at"] is not None
