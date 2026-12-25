"""Phase 2 integration tests for Auth APIs, MFA, 5-role RBAC, and Category seeding."""

import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from unittest.mock import patch

import fakeredis.aioredis
import pyotp
import pytest
from app.core.config import Settings
from app.core.csrf import CSRF_COOKIE_NAME, CSRF_HEADER_NAME, REFRESH_COOKIE_NAME
from app.core.jwt import generate_rsa_keypair
from app.core.mfa import generate_mfa_encryption_key
from app.core.security import hash_password
from app.db.session import create_engine_from_settings, get_db_session
from app.main import create_app
from app.models.identity import User, UserSession
from app.models.marketplace import Category
from app.models.rbac_audit import AdminRole, UserAdminRole
from app.services.seed_service import seed_initial_categories, seed_rbac_roles_and_permissions
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker


@pytest.fixture
async def phase2_env() -> AsyncIterator[
    tuple[AsyncClient, async_sessionmaker[AsyncSession], Settings, list[uuid.UUID]]
]:
    base_settings = Settings()
    if not base_settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be configured for Phase 2 integration tests.")

    priv_pem, pub_pem = generate_rsa_keypair()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-p2-k1",
            "mfa_encryption_key": generate_mfa_encryption_key(),
            "hibp_enabled": True,
            "hibp_fail_open": True,
            "redis_required": True,
            "login_ip_limit_count": 50,
            "otp_phone_limit_count": 20,
            "otp_resend_cooldown_seconds": 15,
        }
    )

    engine = create_engine_from_settings(app_settings)
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    fake_redis = fakeredis.aioredis.FakeRedis(decode_responses=True)

    app = create_app(custom_settings=app_settings)
    app.state.db_engine = engine
    app.state.redis_client = fake_redis

    async def _override_db() -> AsyncIterator[AsyncSession]:
        async with factory() as sess:
            try:
                yield sess
            except Exception:
                await sess.rollback()
                raise

    app.dependency_overrides[get_db_session] = _override_db

    # Ensure idempotent seed data exists before tests
    async with factory() as s:
        await seed_rbac_roles_and_permissions(s)
        await seed_initial_categories(s)
        await s.commit()

    created_user_ids: list[uuid.UUID] = []
    transport = ASGITransport(app=app)
    async with AsyncClient(
        transport=transport,
        base_url="http://testserver",
        headers={"Origin": "http://localhost:3000"},
    ) as client:
        try:
            yield client, factory, app_settings, created_user_ids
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
                            text("DELETE FROM user_admin_roles WHERE user_id = :u"),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text("DELETE FROM otp_verifications WHERE user_id = :u"),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text("DELETE FROM password_history WHERE user_id = :u"),
                            {"u": str(uid)},
                        )
                        await conn.execute(
                            text("DELETE FROM user_sessions WHERE user_id = :u"),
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
                            text(
                                "UPDATE users SET status = 'deactivated', deleted_at = now() "
                                "WHERE id = :u"
                            ),
                            {"u": str(uid)},
                        )
                await mig_engine.dispose()


@pytest.mark.asyncio
async def test_category_seed_idempotency_and_api(
    phase2_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        list[uuid.UUID],
    ],
) -> None:
    client, factory, _, _ = phase2_env

    # Repeat seeding to verify idempotency (no duplicates)
    async with factory() as s:
        await seed_initial_categories(s)
        await seed_rbac_roles_and_permissions(s)
        await s.commit()
        cats = (await s.execute(select(Category))).scalars().all()
        assert len({c.slug for c in cats}) >= 8

    res = await client.get("/api/v1/categories")
    assert res.status_code == 200
    names = [item["name"] for item in res.json()]
    slugs = [item["slug"] for item in res.json()]
    expected_categories = (
        "Electrical",
        "Construction",
        "Plumbing",
        "Painting",
        "Carpentry",
        "Maintenance",
        "Video Editing, Ads & Photography",
        "IT Freelancing & Enterprise Solutions",
    )
    for expected in expected_categories:
        assert expected in names
    assert {"electrical", "media-production", "it-solutions"}.issubset(set(slugs))


@pytest.mark.asyncio
async def test_full_auth_lifecycle_register_otp_login_refresh_recovery_and_logout(
    phase2_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        list[uuid.UUID],
    ],
) -> None:
    client, _factory, _, created_user_ids = phase2_env
    suffix = uuid.uuid4().hex[:8]
    email = f"client-{suffix}@example.com"
    phone = f"+919{str(uuid.uuid4().int % 10**9).zfill(9)}"
    password = f"Vorksy#Auth{suffix}!"

    # Privilege escalation / extra field check on /register
    bad_reg = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Attacker",
            "email": email,
            "phone": phone,
            "password": password,
            "confirm_password": password,
            "account_type": "admin",
            "accepted_terms": True,
        },
    )
    assert bad_reg.status_code == 422

    # Breached password rejection
    with patch("app.services.auth_service.check_password_breached", return_value=True):
        breached_reg = await client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Test Client",
                "email": email,
                "phone": phone,
                "password": password,
                "confirm_password": password,
                "account_type": "client",
                "accepted_terms": True,
            },
        )
        assert breached_reg.status_code == 422

    # Valid registration capturing issued OTP cleanly from service
    captured_otps: list[str] = []
    orig_issue = __import__(
        "app.services.otp_service", fromlist=["OtpService"]
    ).OtpService.issue_otp

    async def _spy_issue(self: object, *args: object, **kwargs: object) -> str:
        code = await orig_issue(self, *args, **kwargs)
        captured_otps.append(code)
        return code

    with (
        patch("app.services.auth_service.check_password_breached", return_value=False),
        patch("app.services.otp_service.OtpService.issue_otp", new=_spy_issue),
    ):
        reg_res = await client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Test Client",
                "email": email,
                "phone": phone,
                "password": password,
                "confirm_password": password,
                "account_type": "client",
                "accepted_terms": True,
            },
        )
        assert reg_res.status_code == 201
        user_id = uuid.UUID(reg_res.json()["user_id"])
        created_user_ids.append(user_id)

        # Duplicate rejection
        dup_res = await client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Test Client",
                "email": email,
                "phone": phone,
                "password": password,
                "confirm_password": password,
                "account_type": "client",
                "accepted_terms": True,
            },
        )
        assert dup_res.status_code == 409

    # Login before verification must fail (403)
    unverified_login = await client.post(
        "/api/v1/auth/login",
        json={"identifier": email, "password": password},
    )
    assert unverified_login.status_code == 403

    # Verify phone OTP -> activates user
    verify_res = await client.post(
        "/api/v1/auth/verify-otp",
        json={"identifier": phone, "purpose": "phone_verify", "code": captured_otps[-1]},
    )
    assert verify_res.status_code == 200

    # Wrong password -> 401
    bad_login = await client.post(
        "/api/v1/auth/login",
        json={"identifier": email, "password": "WrongPassword#123!"},
    )
    assert bad_login.status_code == 401

    # Valid login using phone number
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"identifier": phone, "password": password},
    )
    assert login_res.status_code == 200
    login_data = login_res.json()
    access_token = login_data["access_token"]
    csrf_token = login_data["csrf_token"]
    assert login_res.cookies.get(REFRESH_COOKIE_NAME)
    assert login_res.cookies.get(CSRF_COOKIE_NAME) == csrf_token

    # /me and /sessions
    me_res = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["email"] == email

    sess_res = await client.get(
        "/api/v1/auth/sessions",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert sess_res.status_code == 200
    assert len(sess_res.json()) == 1

    # Refresh without CSRF -> 403
    no_csrf_refresh = await client.post("/api/v1/auth/refresh")
    assert no_csrf_refresh.status_code == 403

    # Refresh with CSRF -> 200 and rotates token
    old_refresh_cookie = client.cookies.get(REFRESH_COOKIE_NAME)
    refresh_res = await client.post(
        "/api/v1/auth/refresh",
        headers={CSRF_HEADER_NAME: csrf_token},
    )
    assert refresh_res.status_code == 200
    assert refresh_res.json()["csrf_token"]
    new_access = refresh_res.json()["access_token"]
    assert client.cookies.get(REFRESH_COOKIE_NAME) != old_refresh_cookie

    # Non-enumerating forgot-password for unknown user returns 200
    unknown_fp = await client.post(
        "/api/v1/auth/forgot-password",
        json={"identifier": "nobody-known@example.com"},
    )
    assert unknown_fp.status_code == 200

    # Forgot + reset password enforcing history & revoking sessions
    with patch("app.services.otp_service.OtpService.issue_otp", new=_spy_issue):
        fp_res = await client.post(
            "/api/v1/auth/forgot-password",
            json={"identifier": phone},
        )
        assert fp_res.status_code == 200

    with patch("app.services.auth_service.check_password_breached", return_value=False):
        reuse_reset = await client.post(
            "/api/v1/auth/reset-password",
            json={
                "identifier": phone,
                "code": captured_otps[-1],
                "new_password": password,
                "confirm_password": password,
            },
        )
        assert reuse_reset.status_code == 422

    # Issue a recovery OTP via email channel and reset to a fresh password
    with patch("app.services.otp_service.OtpService.issue_otp", new=_spy_issue):
        fp_email_res = await client.post(
            "/api/v1/auth/forgot-password",
            json={"identifier": email},
        )
        assert fp_email_res.status_code == 200

    new_password = f"Vorksy#NewPass{suffix}!"
    with patch("app.services.auth_service.check_password_breached", return_value=False):
        reset_res = await client.post(
            "/api/v1/auth/reset-password",
            json={
                "identifier": email,
                "code": captured_otps[-1],
                "new_password": new_password,
                "confirm_password": new_password,
            },
        )
        assert reset_res.status_code == 200

    # Old access token's session was revoked by password reset -> /me returns 401
    revoked_me = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {new_access}"},
    )
    assert revoked_me.status_code == 401

    # Login with new password + logout-all
    relogin = await client.post(
        "/api/v1/auth/login",
        json={"identifier": email, "password": new_password},
    )
    assert relogin.status_code == 200
    tok2 = relogin.json()["access_token"]
    csrf2 = relogin.json()["csrf_token"]
    out_all = await client.post(
        "/api/v1/auth/logout-all",
        headers={"Authorization": f"Bearer {tok2}", CSRF_HEADER_NAME: csrf2},
    )
    assert out_all.status_code == 200


@pytest.mark.asyncio
async def test_admin_mfa_step_up_and_five_role_rbac(
    phase2_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        list[uuid.UUID],
    ],
) -> None:
    client, factory, _, created_user_ids = phase2_env

    async def _create_admin_with_role(role_code: str) -> tuple[uuid.UUID, str, str]:
        uid = uuid.uuid4()
        created_user_ids.append(uid)
        em = f"{role_code}-{uid.hex[:6]}@example.com"
        pw = f"Admin#Pass{uid.hex[:8]}!"
        async with factory() as s:
            await s.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
            s.add(
                User(
                    id=uid,
                    email=em,
                    phone_e164=f"+919{str(uid.int % 10**9).zfill(9)}",
                    password_hash=hash_password(pw),
                    account_type="admin",
                    full_name=f"Admin {role_code}",
                    status="active",
                )
            )
            await s.flush()
            role = (
                await s.execute(select(AdminRole).where(AdminRole.code == role_code))
            ).scalar_one()
            s.add(UserAdminRole(user_id=uid, role_id=role.id))
            await s.commit()
        return uid, em, pw

    async def _login_and_enroll_mfa(em: str, pw: str) -> tuple[str, str, str]:
        login_res = await client.post("/api/v1/auth/login", json={"identifier": em, "password": pw})
        assert login_res.status_code == 200
        tok = login_res.json()["access_token"]
        csrf = login_res.json()["csrf_token"]

        # Before MFA enrollment, admin RBAC endpoints must return 403
        blocked = await client.get(
            "/api/v1/admin/rbac/audit/access",
            headers={"Authorization": f"Bearer {tok}"},
        )
        assert blocked.status_code == 403

        setup_res = await client.post(
            "/api/v1/auth/admin/mfa/setup",
            headers={"Authorization": f"Bearer {tok}"},
        )
        assert setup_res.status_code == 200
        secret = setup_res.json()["manual_entry_secret"]

        code = pyotp.TOTP(secret).now()
        verify_res = await client.post(
            "/api/v1/auth/admin/mfa/verify",
            headers={"Authorization": f"Bearer {tok}"},
            json={"code": code},
        )
        assert verify_res.status_code == 200
        recovery_codes = verify_res.json()["recovery_codes"]
        assert len(recovery_codes) == 10
        return tok, csrf, recovery_codes[0]

    # 1. Super Admin: enroll MFA, test recovery login, test 5-minute step-up & role assignment
    super_id, super_email, super_pw = await _create_admin_with_role("super_admin")
    super_tok, super_csrf, recovery_code = await _login_and_enroll_mfa(super_email, super_pw)

    # Re-login as MFA-enabled admin -> mfa_required=True and blocked until challenge/recovery
    relogin = await client.post(
        "/api/v1/auth/login",
        json={"identifier": super_email, "password": super_pw},
    )
    assert relogin.status_code == 200
    assert relogin.json()["mfa_required"] is True
    pre_mfa_tok = relogin.json()["access_token"]
    pre_mfa_csrf = relogin.json()["csrf_token"]

    denied_before_mfa = await client.get(
        "/api/v1/admin/rbac/audit/access",
        headers={"Authorization": f"Bearer {pre_mfa_tok}"},
    )
    assert denied_before_mfa.status_code == 403

    rec_res = await client.post(
        "/api/v1/auth/admin/mfa/recovery",
        headers={"Authorization": f"Bearer {pre_mfa_tok}"},
        json={"recovery_code": recovery_code},
    )
    assert rec_res.status_code == 200
    mfa_tok = rec_res.json()["access_token"]

    # Reuse of same recovery code must fail
    rec_reuse = await client.post(
        "/api/v1/auth/admin/mfa/recovery",
        headers={"Authorization": f"Bearer {pre_mfa_tok}"},
        json={"recovery_code": recovery_code},
    )
    assert rec_reuse.status_code == 401

    # Super Admin has all capabilities including step-up role assignment
    reviewer_id, rev_email, rev_pw = await _create_admin_with_role("project_reviewer")
    assign_ok = await client.post(
        "/api/v1/admin/rbac/roles/assign",
        headers={"Authorization": f"Bearer {mfa_tok}", CSRF_HEADER_NAME: pre_mfa_csrf},
        json={"user_id": str(reviewer_id), "role_code": "project_reviewer"},
    )
    assert assign_ok.status_code == 200

    # Expire step_up_verified_at past 5 minutes -> must reject with 403 STEP_UP_REQUIRED
    async with factory() as s:
        await s.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
        sess_row = (
            await s.execute(
                select(UserSession)
                .where(UserSession.user_id == super_id, UserSession.revoked_at.is_(None))
                .order_by(UserSession.created_at.desc())
                .limit(1)
            )
        ).scalar_one()
        sess_row.step_up_verified_at = datetime.now(UTC) - timedelta(minutes=6)
        await s.commit()

    step_up_expired = await client.post(
        "/api/v1/admin/rbac/roles/assign",
        headers={"Authorization": f"Bearer {mfa_tok}", CSRF_HEADER_NAME: pre_mfa_csrf},
        json={"user_id": str(reviewer_id), "role_code": "project_reviewer"},
    )
    assert step_up_expired.status_code == 403
    assert step_up_expired.json()["error"]["code"] == "STEP_UP_REQUIRED"

    # 2. Check remaining 4 roles: allow/deny enforcement
    role_matrix_checks = [
        (
            "project_reviewer",
            rev_email,
            rev_pw,
            "/api/v1/admin/rbac/projects/access",
            "/api/v1/admin/rbac/finance/access",
            "audit:read_projects",
        ),
        (
            "user_manager",
            None,
            None,
            "/api/v1/admin/rbac/users/access",
            "/api/v1/admin/rbac/projects/access",
            "audit:read_users",
        ),
        (
            "finance_manager",
            None,
            None,
            "/api/v1/admin/rbac/finance/access",
            "/api/v1/admin/rbac/users/access",
            "audit:read_finance",
        ),
        (
            "support_manager",
            None,
            None,
            "/api/v1/admin/rbac/support/access",
            "/api/v1/admin/rbac/finance/access",
            "audit:read_support",
        ),
    ]
    for (
        role_code,
        existing_em,
        existing_pw,
        allow_url,
        deny_url,
        expected_audit,
    ) in role_matrix_checks:
        if existing_em and existing_pw:
            em, pw = existing_em, existing_pw
        else:
            _, em, pw = await _create_admin_with_role(role_code)
        tok, _, _ = await _login_and_enroll_mfa(em, pw)

        allow_res = await client.get(allow_url, headers={"Authorization": f"Bearer {tok}"})
        assert allow_res.status_code == 200

        deny_res = await client.get(deny_url, headers={"Authorization": f"Bearer {tok}"})
        assert deny_res.status_code == 403

        audit_res = await client.get(
            "/api/v1/admin/rbac/audit/access",
            headers={"Authorization": f"Bearer {tok}"},
        )
        assert audit_res.status_code == 200
        assert audit_res.json()["audit_scopes"] == [expected_audit]

    _ = (super_tok, super_csrf)
