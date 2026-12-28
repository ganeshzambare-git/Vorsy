"""Integration tests for Admin Featured Product Management & Watermark Configuration."""

import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from io import BytesIO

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
from app.services.seed_service import (
    seed_initial_categories,
    seed_product_categories,
    seed_rbac_roles_and_permissions,
)
from app.services.storage_service import InMemoryObjectStorageBackend
from httpx import ASGITransport, AsyncClient
from PIL import Image
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker


def _make_png_bytes(width: int = 320, height: int = 200) -> bytes:
    buf = BytesIO()
    Image.new("RGB", (width, height), (20, 80, 140)).save(buf, format="PNG")
    return buf.getvalue()


@pytest.mark.asyncio
async def test_products_and_watermarks_lifecycle_rbac_and_public_isolation() -> None:
    """Verify PROD-01..08 & WM-01..10: RBAC, image watermarking, preview, reprocess, public API."""
    base_settings = Settings()
    if not base_settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be configured for product/watermark tests.")

    priv_pem, pub_pem = generate_rsa_keypair()
    mfa_key = generate_mfa_encryption_key()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-prod-wm-test",
            "mfa_encryption_key": mfa_key,
            "hibp_enabled": False,
            "redis_required": True,
            "login_ip_limit_count": 100,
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
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        await seed_product_categories(sess)
        await sess.commit()

    cust_id = uuid.uuid4()
    adm_id = uuid.uuid4()
    totp_secret = generate_totp_secret()
    pw = "Vorksy#ProdWm2026!"
    pw_hash = hash_password(pw)

    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
        cust_email = f"pcust-{cust_id.hex[:6]}@example.com"
        adm_email = f"padm-{adm_id.hex[:6]}@example.com"
        sess.add_all(
            [
                User(
                    id=cust_id,
                    email=cust_email,
                    phone_e164=f"+9197{cust_id.int % 10**8:08d}",
                    password_hash=pw_hash,
                    account_type="client",
                    full_name="Public Customer",
                    status="active",
                    phone_verified_at=datetime.now(UTC),
                ),
                User(
                    id=adm_id,
                    email=adm_email,
                    phone_e164=f"+9197{adm_id.int % 10**8:08d}",
                    password_hash=pw_hash,
                    account_type="admin",
                    full_name="Super Product Admin",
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
            c_login = await client.post(
                "/api/v1/auth/login",
                json={
                    "identifier": cust_email,
                    "password": pw,
                    "expected_account_type": "customer",
                },
            )
            assert c_login.status_code == 200
            c_tok = c_login.json()["access_token"]

            a_login = await client.post(
                "/api/v1/auth/login",
                json={"identifier": adm_email, "password": pw, "expected_account_type": "admin"},
            )
            assert a_login.status_code == 200
            mfa = await client.post(
                "/api/v1/auth/admin/mfa/challenge",
                json={"code": pyotp.TOTP(totp_secret).now()},
                headers={
                    "Authorization": f"Bearer {a_login.json()['access_token']}",
                    CSRF_HEADER_NAME: a_login.json()["csrf_token"],
                },
            )
            assert mfa.status_code == 200
            a_tok = mfa.json()["access_token"]
            a_csrf = mfa.json()["csrf_token"]
            a_headers = {"Authorization": f"Bearer {a_tok}", CSRF_HEADER_NAME: a_csrf}

            # 1. Customer blocked from Admin product & watermark APIs (403)
            assert (
                await client.get(
                    "/api/v1/admin/products", headers={"Authorization": f"Bearer {c_tok}"}
                )
            ).status_code == 403
            assert (
                await client.get(
                    "/api/v1/admin/watermarks/configs", headers={"Authorization": f"Bearer {c_tok}"}
                )
            ).status_code == 403

            # 2. Admin lists product categories and creates a watermark config + preview
            client.cookies.set(CSRF_COOKIE_NAME, a_csrf)
            cats = (await client.get("/api/v1/admin/products/categories", headers=a_headers)).json()
            elec_cat = next(c for c in cats if c["slug"] == "electrical")
            it_cat = next(c for c in cats if c["slug"] == "it-solutions")

            wm_res = await client.post(
                "/api/v1/admin/watermarks/configs",
                headers=a_headers,
                json={
                    "name": f"Elec Default {uuid.uuid4().hex[:6]}",
                    "watermark_type": "combined",
                    "position": "bottom-right",
                    "opacity": 0.45,
                    "width_ratio": 0.20,
                    "margin_x": 16,
                    "margin_y": 16,
                    "rotation": 0.0,
                    "is_enabled": True,
                    "application_scope": "product",
                    "service_slug": "electrical",
                    "publication_status": "active",
                    "layers": {
                        "text": "VORKSY VERIFIED",
                        "font_size": 24,
                        "text_color": "#FFFFFF",
                        "sponsor_enabled": True,
                    },
                },
            )
            assert wm_res.status_code == 201, wm_res.text
            wm_cfg = wm_res.json()

            # Preview on server (Electrical vs IT — IT must NOT get sponsor_co_branded)
            prev_it = await client.post(
                "/api/v1/admin/watermarks/preview",
                headers=a_headers,
                json={
                    "service_slug": "it-solutions",
                    "watermark_type": "combined",
                    "layers": {"text": "VORKSY IT", "sponsor_enabled": True},
                },
            )
            assert prev_it.status_code == 200
            assert prev_it.json()["watermark_applied"] is True
            assert prev_it.json()["sponsor_co_branded"] is False
            assert prev_it.json()["watermarked_data_url"].startswith("data:image/png;base64,")

            # 3. Admin creates draft product, uploads image, checks original & watermarked
            prod_res = await client.post(
                "/api/v1/admin/products",
                headers=a_headers,
                json={
                    "category_id": elec_cat["id"],
                    "watermark_config_id": wm_cfg["id"],
                    "sku": "VRK-ELEC-101",
                    "brand": "VORKSY Certified",
                    "title": "Smart 3-Phase Distribution Panel",
                    "description": "Industrial grade MCB distribution panel with surge protection.",
                    "short_description": "3-Phase MCB panel",
                    "admin_notes": "Internal procurement note - never public",
                    "featured": True,
                    "featured_order": 1,
                    "status": "draft",
                },
            )
            assert prod_res.status_code == 201, prod_res.text
            prod = prod_res.json()

            raw_png = _make_png_bytes()
            up_res = await client.post(
                f"/api/v1/admin/products/{prod['id']}/images",
                headers=a_headers,
                files={"file": ("panel.png", raw_png, "image/png")},
                data={"alt_text": "3-Phase Panel", "is_primary": "true", "display_order": "0"},
            )
            assert up_res.status_code == 201, up_res.text
            img_out = up_res.json()
            assert img_out["processing_status"] == "processed"
            assert img_out["watermark_applied"] is True

            # Original preserved identically for admin download
            orig_dl = await client.get(
                f"/api/v1/admin/products/{prod['id']}/images/{img_out['id']}/original",
                headers=a_headers,
            )
            assert orig_dl.status_code == 200
            assert orig_dl.content == raw_png

            # Draft product NOT visible publicly
            assert (await client.get(f"/api/v1/products/{prod['id']}")).status_code == 404
            pub_draft_list = (await client.get("/api/v1/products")).json()
            assert all(item["id"] != prod["id"] for item in pub_draft_list)

            # 4. Publish product -> visible publicly with ZERO admin_notes or financial fields
            pub_res = await client.post(
                f"/api/v1/admin/products/{prod['id']}/publish", headers=a_headers
            )
            assert pub_res.status_code == 200
            assert pub_res.json()["status"] == "published"

            pub_detail = await client.get(f"/api/v1/products/{prod['id']}")
            assert pub_detail.status_code == 200
            pub_json = pub_detail.json()
            assert "admin_notes" not in pub_json
            assert "price" not in pub_json
            assert pub_json["featured"] is True

            proc_dl = await client.get(img_out["processed_url"])
            assert proc_dl.status_code == 200
            assert proc_dl.content != raw_png

            # 5. Bulk reprocess dry-run & confirmed run + dashboard stats
            dry = await client.post(
                "/api/v1/admin/watermarks/reprocess",
                headers=a_headers,
                json={"config_id": wm_cfg["id"], "confirm": False, "product_ids": [prod["id"]]},
            )
            assert dry.status_code == 200
            assert dry.json()["confirmed"] is False
            assert dry.json()["affected_count"] == 1

            reproc = await client.post(
                "/api/v1/admin/watermarks/reprocess",
                headers=a_headers,
                json={"config_id": wm_cfg["id"], "confirm": True, "product_ids": [prod["id"]]},
            )
            assert reproc.status_code == 200
            assert reproc.json()["processed_count"] == 1

            stats = (await client.get("/api/v1/admin/products/stats", headers=a_headers)).json()
            assert stats["total_products"] >= 1
            assert stats["published_products"] >= 1

            # Ensure IT category is unused warning clean
            assert it_cat["slug"] == "it-solutions"
    finally:
        async with factory() as sess:
            await sess.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
            await sess.execute(
                text("DELETE FROM users WHERE id = ANY(:ids)"),
                {"ids": [cust_id, adm_id]},
            )
            await sess.commit()
        await engine.dispose()
