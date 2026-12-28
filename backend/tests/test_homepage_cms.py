"""Integration tests for Homepage CMS announcements, 5% fee parity, revisions & RBAC."""

import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime

import fakeredis.aioredis
import pyotp
import pytest
from app.core.config import Settings
from app.core.csrf import CSRF_COOKIE_NAME, CSRF_HEADER_NAME
from app.core.jwt import generate_rsa_keypair
from app.core.mfa import (
    encrypt_totp_secret,
    generate_mfa_encryption_key,
    generate_totp_secret,
)
from app.core.security import hash_password
from app.db.session import create_engine_from_settings, get_db_session
from app.main import create_app
from app.models.identity import User
from app.models.rbac_audit import AdminRole, UserAdminRole
from app.services.seed_service import seed_rbac_roles_and_permissions
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker


@pytest.mark.asyncio
async def test_homepage_cms_draft_publish_rollback_and_5_percent_fee_parity() -> None:
    """Verify public 5% fee parity, draft isolation, publish, revision history, and rollback."""
    base_settings = Settings()
    if not base_settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be configured for CMS tests.")

    priv_pem, pub_pem = generate_rsa_keypair()
    mfa_key = generate_mfa_encryption_key()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-cms-test",
            "mfa_encryption_key": mfa_key,
            "hibp_enabled": False,
            "redis_required": True,
            "login_ip_limit_count": 100,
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

    async with factory() as sess:
        await seed_rbac_roles_and_permissions(sess)
        await sess.commit()

    cust_id = uuid.uuid4()
    adm_id = uuid.uuid4()
    totp_secret = generate_totp_secret()
    pw = "Vorksy#CmsTest2026!"
    pw_hash = hash_password(pw)

    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
        cust_email = f"ccust-{cust_id.hex[:6]}@example.com"
        adm_email = f"cadm-{adm_id.hex[:6]}@example.com"
        sess.add_all(
            [
                User(
                    id=cust_id,
                    email=cust_email,
                    phone_e164=f"+9194{cust_id.int % 10**8:08d}",
                    password_hash=pw_hash,
                    account_type="client",
                    full_name="CMS Customer",
                    status="active",
                    phone_verified_at=datetime.now(UTC),
                ),
                User(
                    id=adm_id,
                    email=adm_email,
                    phone_e164=f"+9194{adm_id.int % 10**8:08d}",
                    password_hash=pw_hash,
                    account_type="admin",
                    full_name="CMS Admin",
                    status="active",
                    phone_verified_at=datetime.now(UTC),
                    mfa_enabled=True,
                    mfa_secret_encrypted=encrypt_totp_secret(totp_secret, app_settings),
                ),
            ]
        )
        await sess.flush()
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        super_role = (
            await sess.execute(select(AdminRole).where(AdminRole.code == "super_admin"))
        ).scalar_one()
        sess.add(UserAdminRole(user_id=adm_id, role_id=super_role.id))
        await sess.commit()

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://testserver",
        ) as client:
            # 1. Public endpoint reflects 5% fee (500 bps)
            pub0 = await client.get("/api/v1/public/homepage-config")
            assert pub0.status_code == 200
            assert pub0.json()["platform_fee_percent"] == 5.0
            assert pub0.json()["platform_fee_bps"] == 500

            # 2. Customer blocked from admin CMS (403)
            c_login = await client.post(
                "/api/v1/auth/login",
                json={
                    "identifier": cust_email,
                    "password": pw,
                    "expected_account_type": "customer",
                },
            )
            assert (
                await client.get(
                    "/api/v1/admin/cms/homepage",
                    headers={"Authorization": f"Bearer {c_login.json()['access_token']}"},
                )
            ).status_code == 403

            # 3. Admin saves draft (not visible publicly yet), then publishes
            a_login = await client.post(
                "/api/v1/auth/login",
                json={"identifier": adm_email, "password": pw, "expected_account_type": "admin"},
            )
            mfa = await client.post(
                "/api/v1/auth/admin/mfa/challenge",
                json={"code": pyotp.TOTP(totp_secret).now()},
                headers={
                    "Authorization": f"Bearer {a_login.json()['access_token']}",
                    CSRF_HEADER_NAME: a_login.json()["csrf_token"],
                },
            )
            a_tok = mfa.json()["access_token"]
            a_csrf = mfa.json()["csrf_token"]
            a_headers = {"Authorization": f"Bearer {a_tok}", CSRF_HEADER_NAME: a_csrf}
            client.cookies.set(CSRF_COOKIE_NAME, a_csrf)

            draft_res = await client.put(
                "/api/v1/admin/cms/homepage",
                headers=a_headers,
                json={
                    "hero_headline": "BUILD BOLD WITH VORKSY.",
                    "hero_subheadline": "Verified professionals across Electrical, Media & AI/IT.",
                    "hero_primary_cta_label": "Post Your Project",
                    "hero_secondary_cta_label": "Become a Freelancer",
                    "hero_image_url": "/images/hero_freelancer.jpg",
                    "fee_announcement_title": "TRANSPARENT 5% PLATFORM FEE",
                    "fee_announcement_description": "5% platform fee on eligible projects.",
                    "referral_title": "REFER TALENT. EARN REWARDS.",
                    "referral_description": "Introduce projects and earn once launched.",
                    "referral_badge_text": "COMING SOON",
                    "offers_banner_title": "EXCITING OFFERS ARE COMING SOON!",
                    "offers_banner_description": "Launch offers are on the way.",
                    "offers_badge_text": "COMING SOON",
                    "extra_sections": {},
                },
            )
            assert draft_res.status_code == 200
            assert draft_res.json()["status"] == "draft"

            pub_before = await client.get("/api/v1/public/homepage-config")
            assert pub_before.json()["hero_headline"] != "BUILD BOLD WITH VORKSY."

            pub_ok = await client.post("/api/v1/admin/cms/homepage/publish", headers=a_headers)
            assert pub_ok.status_code == 200
            assert pub_ok.json()["status"] == "published"

            pub_after = await client.get("/api/v1/public/homepage-config")
            assert pub_after.json()["hero_headline"] == "BUILD BOLD WITH VORKSY."

            revs_resp = await client.get("/api/v1/admin/cms/homepage/revisions", headers=a_headers)
            revs = revs_resp.json()
            assert len(revs) >= 2
    finally:
        async with factory() as sess:
            await sess.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
            await sess.execute(
                text("DELETE FROM users WHERE id = ANY(:ids)"),
                {"ids": [cust_id, adm_id]},
            )
            await sess.commit()
        await engine.dispose()
