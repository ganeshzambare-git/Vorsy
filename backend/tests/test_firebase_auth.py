"""Integration & security tests for Firebase Auth (Email, Google, GitHub, Linking & RBAC)."""

import uuid
from collections.abc import AsyncIterator

import fakeredis.aioredis
import pytest
from app.core.config import Settings
from app.core.firebase import FirebaseTokenVerifier, FirebaseVerifiedIdentity
from app.core.jwt import decode_access_token, generate_rsa_keypair
from app.core.mfa import generate_mfa_encryption_key
from app.core.security import hash_password
from app.db.session import create_engine_from_settings, get_db_session
from app.exceptions import UnauthorizedError
from app.main import create_app
from app.models.identity import SecurityEvent, User
from app.services.seed_service import seed_initial_categories, seed_rbac_roles_and_permissions
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker


class _MockFirebaseVerifier(FirebaseTokenVerifier):
    """Deterministic server-side token verifier test double keyed by bearer string."""

    def __init__(self, tokens: dict[str, FirebaseVerifiedIdentity | Exception]) -> None:
        self._tokens = tokens

    def verify_id_token(self, *, id_token: str, settings: Settings) -> FirebaseVerifiedIdentity:
        del settings
        entry = self._tokens.get(id_token)
        if entry is None:
            raise UnauthorizedError(
                "Invalid Firebase authentication token.",
                code="INVALID_FIREBASE_TOKEN",
            )
        if isinstance(entry, Exception):
            raise entry
        return entry


@pytest.fixture
async def firebase_auth_env() -> AsyncIterator[
    tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        dict[str, FirebaseVerifiedIdentity | Exception],
        list[uuid.UUID],
    ]
]:
    base_settings = Settings()
    if not base_settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be configured for Firebase auth tests.")

    priv_pem, pub_pem = generate_rsa_keypair()
    mfa_key = generate_mfa_encryption_key()
    app_settings = base_settings.model_copy(
        update={
            "environment": "testing",
            "database_url": base_settings.test_database_url,
            "jwt_private_key_pem": priv_pem,
            "jwt_public_key_pem": pub_pem,
            "jwt_active_kid": "vorksy-fb-test",
            "mfa_encryption_key": mfa_key,
            "hibp_enabled": False,
            "redis_required": True,
            "login_ip_limit_count": 100,
        }
    )
    engine = create_engine_from_settings(app_settings)
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    fake_redis = fakeredis.aioredis.FakeRedis(decode_responses=True)
    token_map: dict[str, FirebaseVerifiedIdentity | Exception] = {}

    app = create_app(custom_settings=app_settings)
    app.state.db_engine = engine
    app.state.redis_client = fake_redis
    app.state.firebase_verifier = _MockFirebaseVerifier(token_map)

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
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://testserver",
        headers={"Origin": "http://localhost:3000"},
    ) as client:
        try:
            yield client, factory, app_settings, token_map, created_user_ids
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
                            "DELETE FROM user_admin_roles WHERE user_id = :u",
                            "DELETE FROM user_sessions WHERE user_id = :u",
                            "DELETE FROM password_history WHERE user_id = :u",
                            "UPDATE users SET status = 'deactivated', deleted_at = now() "
                            "WHERE id = :u",
                        ):
                            await conn.execute(text(stmt), {"u": str(uid)})
                await mig_engine.dispose()


@pytest.mark.asyncio
async def test_firebase_google_github_onboarding_linking_and_rbac_isolation(
    firebase_auth_env: tuple[
        AsyncClient,
        async_sessionmaker[AsyncSession],
        Settings,
        dict[str, FirebaseVerifiedIdentity | Exception],
        list[uuid.UUID],
    ],
) -> None:
    """Verify AUTH-03..15: Firebase verification, onboarding, linking, admin block & isolation."""
    client, factory, app_settings, token_map, created_ids = firebase_auth_env
    sfx = uuid.uuid4().hex[:8]

    # 1. Invalid / revoked / unverified tokens fail closed
    tok_invalid = "invalid-token-" + "x" * 24
    tok_revoked = "revoked-token-" + "x" * 24
    tok_unverified = "unverified-token-" + "x" * 24
    token_map[tok_revoked] = UnauthorizedError(
        "Firebase session has been revoked.", code="FIREBASE_TOKEN_REVOKED"
    )
    token_map[tok_unverified] = FirebaseVerifiedIdentity(
        uid=f"fb-unv-{sfx}",
        email=f"unverified-{sfx}@example.com",
        email_verified=False,
        name="Unverified User",
        provider="firebase_email",
    )

    assert (
        await client.post("/api/v1/auth/firebase", json={"id_token": tok_invalid})
    ).status_code == 401
    assert (
        await client.post("/api/v1/auth/firebase", json={"id_token": tok_revoked})
    ).status_code == 401
    assert (
        await client.post("/api/v1/auth/firebase", json={"id_token": tok_unverified})
    ).status_code == 403

    # 2. Brand-new Google Worker requires role + specialization + terms before onboarding
    google_worker_tok = "google-worker-tok-" + "x" * 20
    google_worker_uid = f"fb-gw-{sfx}"
    google_worker_email = f"gworker-{sfx}@example.com"
    token_map[google_worker_tok] = FirebaseVerifiedIdentity(
        uid=google_worker_uid,
        email=google_worker_email,
        email_verified=True,
        name="Google Electrical Worker",
        provider="google",
    )

    incomplete = await client.post(
        "/api/v1/auth/firebase",
        json={"id_token": google_worker_tok, "mode": "login"},
    )
    assert incomplete.status_code == 422
    assert incomplete.json()["error"]["code"] == "ONBOARDING_DETAILS_REQUIRED"

    # Public admin creation via Firebase is strictly blocked
    adm_attempt = await client.post(
        "/api/v1/auth/firebase",
        json={
            "id_token": google_worker_tok,
            "mode": "register",
            "expected_account_type": "admin",
            "accepted_terms": True,
        },
    )
    assert adm_attempt.status_code == 403

    # Complete Google Worker registration as Electrical Specialist
    w_reg = await client.post(
        "/api/v1/auth/firebase",
        json={
            "id_token": google_worker_tok,
            "mode": "register",
            "expected_account_type": "worker",
            "expected_worker_specialization": "electrical",
            "accepted_terms": True,
        },
    )
    assert w_reg.status_code == 200, w_reg.text
    w_body = w_reg.json()
    w_uid = uuid.UUID(w_body["user"]["id"])
    created_ids.append(w_uid)
    assert w_body["user"]["account_type"] == "freelancer"
    assert w_body["user"]["worker_specialization"] == "electrical"
    claims = decode_access_token(w_body["access_token"], settings=app_settings)
    assert claims["spec"] == "electrical"

    # Worker cannot log in via Customer portal or different specialization
    assert (
        await client.post(
            "/api/v1/auth/firebase",
            json={
                "id_token": google_worker_tok,
                "mode": "login",
                "expected_account_type": "customer",
            },
        )
    ).status_code == 403
    assert (
        await client.post(
            "/api/v1/auth/firebase",
            json={
                "id_token": google_worker_tok,
                "mode": "login",
                "expected_account_type": "worker",
                "expected_worker_specialization": "it_solutions",
            },
        )
    ).status_code == 403

    # Federated SSO-only user cannot authenticate with a blank/random local password
    assert (
        await client.post(
            "/api/v1/auth/login",
            json={"identifier": google_worker_email, "password": "SomeRandomPassword123!"},
        )
    ).status_code == 401

    # 3. Safe Account Linking: pre-existing Customer links cleanly on GitHub Sign-In (0 duplicates)
    existing_email = f"linked-cust-{sfx}@example.com"
    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
        cust = User(
            email=existing_email,
            phone_e164=f"+9197{uuid.uuid4().int % 100000000:08d}",
            password_hash=hash_password("Vorksy#NativePass2026!"),
            account_type="client",
            full_name="Existing Native Client",
            status="active",
        )
        sess.add(cust)
        await sess.commit()
        cust_id = cust.id
        created_ids.append(cust_id)

    github_tok = "github-cust-tok-" + "x" * 20
    github_uid = f"fb-gh-{sfx}"
    token_map[github_tok] = FirebaseVerifiedIdentity(
        uid=github_uid,
        email=existing_email,
        email_verified=True,
        name="GitHub Linked Client",
        provider="github",
    )
    linked_res = await client.post(
        "/api/v1/auth/firebase",
        json={"id_token": github_tok, "mode": "login", "expected_account_type": "customer"},
    )
    assert linked_res.status_code == 200, linked_res.text
    assert linked_res.json()["user"]["id"] == str(cust_id)

    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        cnt = int(
            (
                await sess.execute(
                    select(func.count(User.id)).where(text("lower(email) = :em")),
                    {"em": existing_email},
                )
            ).scalar_one()
        )
        assert cnt == 1
        linked_user = (
            await sess.execute(select(User).where(User.id == cust_id))
        ).scalar_one()
        assert linked_user.firebase_uid == github_uid
        assert linked_user.auth_provider == "linked"

    # Conflicting Firebase UID claiming the same verified email is blocked (409 IDENTITY_CONFLICT)
    conflict_tok = "conflict-uid-tok-" + "x" * 20
    token_map[conflict_tok] = FirebaseVerifiedIdentity(
        uid=f"fb-attacker-{sfx}",
        email=existing_email,
        email_verified=True,
        name="Attacker Clone",
        provider="google",
    )
    conflict_res = await client.post(
        "/api/v1/auth/firebase",
        json={"id_token": conflict_tok, "mode": "login"},
    )
    assert conflict_res.status_code == 409
    assert conflict_res.json()["error"]["code"] == "IDENTITY_CONFLICT"

    # 4. Admin accounts cannot bypass MFA / password login via Google/GitHub SSO (403)
    admin_email = f"fb-admin-{sfx}@vorksy.in"
    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
        adm = User(
            email=admin_email,
            phone_e164=f"+9195{uuid.uuid4().int % 100000000:08d}",
            password_hash=hash_password("Vorksy#AdminPass2026!"),
            account_type="admin",
            full_name="Vorksy Admin",
            status="active",
            mfa_enabled=True,
        )
        sess.add(adm)
        await sess.commit()
        adm_id = adm.id
        created_ids.append(adm_id)

    admin_sso_tok = "admin-google-sso-" + "x" * 20
    token_map[admin_sso_tok] = FirebaseVerifiedIdentity(
        uid=f"fb-adm-sso-{sfx}",
        email=admin_email,
        email_verified=True,
        name="Admin Google",
        provider="google",
    )
    adm_sso_res = await client.post(
        "/api/v1/auth/firebase",
        json={"id_token": admin_sso_tok, "mode": "login"},
    )
    assert adm_sso_res.status_code == 403
    assert adm_sso_res.json()["error"]["code"] == "ADMIN_SSO_FORBIDDEN"

    async with factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        ev = (
            await sess.execute(
                select(SecurityEvent)
                .where(
                    SecurityEvent.user_id == adm_id,
                    SecurityEvent.event_type == "login_failed",
                )
                .order_by(SecurityEvent.created_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        assert ev is not None
        assert (ev.metadata_json or {}).get("reason") == "admin_sso_blocked"
