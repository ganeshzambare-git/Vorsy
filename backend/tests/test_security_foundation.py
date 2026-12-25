"""Phase 1 Security Foundation tests: Argon2id, HIBP, RS256, Refresh, RateLimit, OTP, MFA, CSRF."""

import asyncio
import hashlib
import json
import time
import uuid
from datetime import UTC, datetime, timedelta

import fakeredis.aioredis
import httpx
import jwt as pyjwt
import pyotp
import pytest
from app.core.config import Settings
from app.core.csrf import (
    CSRF_COOKIE_NAME,
    CSRF_HEADER_NAME,
    generate_csrf_token,
    validate_origin_and_csrf,
)
from app.core.jwt import (
    create_access_token,
    decode_access_token,
    generate_rsa_keypair,
)
from app.core.mfa import (
    build_provisioning_uri,
    consume_recovery_code,
    decrypt_totp_secret,
    encrypt_totp_secret,
    generate_mfa_encryption_key,
    generate_recovery_codes,
    generate_totp_secret,
    hash_recovery_code,
    is_step_up_valid,
    verify_totp_code,
)
from app.core.rate_limit import RateLimiter
from app.core.security import (
    ARGON2_MEMORY_COST_KIB,
    ARGON2_PARALLELISM,
    ARGON2_TIME_COST,
    check_password_breached,
    hash_password,
    password_hasher,
    validate_password_history,
    validate_password_strength,
    verify_password,
)
from app.db.session import create_engine_from_settings
from app.exceptions import (
    ForbiddenError,
    RateLimitExceededError,
    ServiceUnavailableError,
    UnauthorizedError,
    ValidationError,
)
from app.models.identity import PasswordHistory
from app.services.otp_service import OtpService, normalize_phone_e164
from app.services.session_service import SessionService
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from starlette.requests import Request


@pytest.fixture
def security_settings() -> Settings:
    priv_pem, pub_pem = generate_rsa_keypair()
    return Settings(
        environment="testing",
        secret_key="phase1-test-secret-key-greater-than-thirty-two-bytes",
        jwt_private_key_pem=priv_pem,
        jwt_public_key_pem=pub_pem,
        jwt_active_kid="vorksy-test-k1",
        mfa_encryption_key=generate_mfa_encryption_key(),
        redis_required=False,
    )


def test_argon2id_configuration_and_password_strength() -> None:
    assert password_hasher.memory_cost == ARGON2_MEMORY_COST_KIB == 65536
    assert password_hasher.time_cost == ARGON2_TIME_COST == 3
    assert password_hasher.parallelism == ARGON2_PARALLELISM == 4

    hashed = hash_password("Vorksy#Sec2026!")
    assert hashed.startswith("$argon2id$v=19$m=65536,t=3,p=4$")
    assert verify_password("Vorksy#Sec2026!", hashed) is True
    assert verify_password("Wrong#Sec2026!", hashed) is False

    validate_password_strength("Vorksy#Sec2026!", confirm_password="Vorksy#Sec2026!")

    with pytest.raises(ValidationError, match="do not match"):
        validate_password_strength("Vorksy#Sec2026!", confirm_password="Other#Sec2026!")
    with pytest.raises(ValidationError, match="between 12 and 128"):
        validate_password_strength("Short#1a")
    with pytest.raises(ValidationError, match="too common"):
        validate_password_strength("Password@123")
    with pytest.raises(ValidationError, match="uppercase letter"):
        validate_password_strength("alllowercase#123")


@pytest.mark.asyncio
async def test_hibp_k_anonymity_and_outage_policies() -> None:
    candidate = "Vorksy#BreachedTest2026!"
    sha1 = hashlib.sha1(candidate.encode("utf-8"), usedforsecurity=False).hexdigest().upper()
    prefix, suffix = sha1[:5], sha1[5:]
    seen_urls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_urls.append(str(request.url))
        assert suffix not in str(request.url)
        return httpx.Response(200, text=f"00000000000000000000000000000000000:2\n{suffix}:42\n")

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        breached = await check_password_breached(candidate, http_client=client)
        assert breached is True
        assert seen_urls == [f"https://api.pwnedpasswords.com/range/{prefix}"]

    def fail_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, text="unavailable")

    async with httpx.AsyncClient(transport=httpx.MockTransport(fail_handler)) as fail_client:
        assert (
            await check_password_breached(candidate, fail_open=True, http_client=fail_client)
            is False
        )
        with pytest.raises(ServiceUnavailableError):
            await check_password_breached(candidate, fail_open=False, http_client=fail_client)


def test_rs256_jwt_claims_rotation_and_alg_rejection(security_settings: Settings) -> None:
    user_id = uuid.uuid4()
    session_id = uuid.uuid4()
    token = create_access_token(
        user_id=user_id,
        role="admin",
        session_id=session_id,
        mfa_verified=True,
        settings=security_settings,
    )
    claims = decode_access_token(token, security_settings)
    assert claims["sub"] == str(user_id)
    assert claims["sid"] == str(session_id)
    assert claims["role"] == "admin"
    assert claims["mfa"] is True
    assert claims["iss"] == security_settings.jwt_issuer
    assert claims["aud"] == security_settings.jwt_audience
    assert "email" not in claims and "phone" not in claims and "password" not in claims

    # Key rotation: verify old k1 token using k2 settings holding both public keys
    priv2, pub2 = generate_rsa_keypair()
    rotated = security_settings.model_copy(
        update={
            "jwt_active_kid": "vorksy-test-k2",
            "jwt_private_key_pem": priv2,
            "jwt_public_key_pem": pub2,
            "jwt_public_keys_json": json.dumps(
                {"vorksy-test-k1": security_settings.jwt_public_key_pem}
            ),
        }
    )
    assert decode_access_token(token, rotated)["sub"] == str(user_id)

    # Reject algorithm substitution (HS256) and expired tokens
    hs_token = pyjwt.encode(
        {"sub": str(user_id), "type": "access"},
        security_settings.secret_key,
        algorithm="HS256",
    )
    with pytest.raises(UnauthorizedError):
        decode_access_token(hs_token, security_settings)

    expired = create_access_token(
        user_id=user_id,
        role="client",
        session_id=session_id,
        expires_minutes=-1,
        settings=security_settings,
    )
    with pytest.raises(UnauthorizedError):
        decode_access_token(expired, security_settings)


@pytest.mark.asyncio
async def test_redis_lua_rate_limiter_and_fail_closed_policy(
    security_settings: Settings,
) -> None:
    fake_redis = fakeredis.aioredis.FakeRedis(decode_responses=True)
    # Force redis_required=True so Lua execution in Redis is strictly verified (no fallback).
    lua_settings = security_settings.model_copy(update={"redis_required": True})
    limiter = RateLimiter(fake_redis, lua_settings)

    for _ in range(3):
        await limiter.enforce("rl:test:otp:+919876543210", limit=3, window_seconds=900)

    with pytest.raises(RateLimitExceededError) as exc_info:
        await limiter.enforce("rl:test:otp:+919876543210", limit=3, window_seconds=900)
    assert int(exc_info.value.headers["Retry-After"]) >= 1

    await fake_redis.aclose()

    # Production fail-closed when Redis unavailable
    prod_settings = security_settings.model_copy(
        update={"environment": "production", "redis_required": True}
    )
    prod_limiter = RateLimiter(None, prod_settings)
    with pytest.raises(ServiceUnavailableError):
        await prod_limiter.enforce("rl:prod:login:1.2.3.4", limit=5, window_seconds=60)


def test_admin_mfa_totp_replay_recovery_and_step_up(security_settings: Settings) -> None:
    secret = generate_totp_secret()
    encrypted = encrypt_totp_secret(secret, security_settings)
    assert encrypted != secret
    assert decrypt_totp_secret(encrypted, security_settings) == secret

    uri = build_provisioning_uri(
        secret,
        account_label="admin@vorksy.in",
        issuer_name=security_settings.mfa_issuer_name,
    )
    assert "otpauth://totp/" in uri

    fixed_ts = 1_765_000_000.0
    code = pyotp.TOTP(secret).at(int(fixed_ts))
    ok, step = verify_totp_code(secret, code, last_used_step=None, now_timestamp=fixed_ts)
    assert ok is True and step is not None

    # Same-step TOTP replay must be rejected
    replay_ok, _ = verify_totp_code(secret, code, last_used_step=step, now_timestamp=fixed_ts)
    assert replay_ok is False

    # Recovery codes: single-use consumption
    raw_codes = generate_recovery_codes(5)
    hashes = [hash_recovery_code(c, security_settings) for c in raw_codes]
    consumed, remaining = consume_recovery_code(raw_codes[0], hashes, security_settings)
    assert consumed is True and len(remaining) == 4
    reused, _ = consume_recovery_code(raw_codes[0], remaining, security_settings)
    assert reused is False

    # 5-minute step-up window
    now = datetime.now(UTC)
    assert is_step_up_valid(now - timedelta(minutes=4), window_seconds=300, now=now) is True
    assert is_step_up_valid(now - timedelta(minutes=6), window_seconds=300, now=now) is False


def test_csrf_double_submit_and_origin_validation(security_settings: Settings) -> None:
    token = generate_csrf_token()
    scope = {
        "type": "http",
        "method": "POST",
        "path": "/api/v1/auth/refresh",
        "headers": [
            (b"origin", b"http://localhost:3000"),
            (b"cookie", f"{CSRF_COOKIE_NAME}={token}".encode()),
            (CSRF_HEADER_NAME.lower().encode(), token.encode()),
        ],
    }
    validate_origin_and_csrf(Request(scope), security_settings)

    bad_origin_scope = {
        **scope,
        "headers": [
            (b"origin", b"https://evil.example"),
            (b"cookie", f"{CSRF_COOKIE_NAME}={token}".encode()),
            (CSRF_HEADER_NAME.lower().encode(), token.encode()),
        ],
    }
    with pytest.raises(ForbiddenError):
        validate_origin_and_csrf(Request(bad_origin_scope), security_settings)

    mismatch_scope = {
        **scope,
        "headers": [
            (b"origin", b"http://localhost:3000"),
            (b"cookie", f"{CSRF_COOKIE_NAME}={token}".encode()),
            (CSRF_HEADER_NAME.lower().encode(), b"wrong-csrf-token"),
        ],
    }
    with pytest.raises(ForbiddenError):
        validate_origin_and_csrf(Request(mismatch_scope), security_settings)


@pytest.mark.asyncio
async def test_live_db_refresh_rotation_replay_concurrency_otp_and_password_history(
    security_settings: Settings,
) -> None:
    base_settings = Settings()
    if not base_settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL must be configured for Phase 1 DB security tests.")

    runtime_settings = security_settings.model_copy(
        update={
            "database_url": base_settings.test_database_url,
            "redis_required": True,
        }
    )
    engine = create_engine_from_settings(runtime_settings)
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)

    user_id = uuid.uuid4()
    session_svc = SessionService()
    otp_svc = OtpService()
    fake_redis = fakeredis.aioredis.FakeRedis(decode_responses=True)
    limiter = RateLimiter(fake_redis, runtime_settings)

    try:
        # Setup disposable user in testing DB
        async with factory() as s:
            await s.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
            await s.execute(
                text(
                    """
                    INSERT INTO users (
                        id, email, phone_e164, password_hash, account_type, full_name, status
                    )
                    VALUES (:uid, :email, :phone, :ph, 'client', 'Phase1 Test', 'active')
                    """
                ),
                {
                    "uid": str(user_id),
                    "email": f"p1-{user_id}@example.test",
                    "phone": f"+919{str(user_id.int % 10**9).zfill(9)}",
                    "ph": hash_password("InitialPass#2026!"),
                },
            )
            # Insert 5 historical passwords + 1 older 6th password
            base_time = datetime.now(UTC) - timedelta(days=10)
            for idx in range(6):
                s.add(
                    PasswordHistory(
                        user_id=user_id,
                        password_hash=hash_password(f"HistPass#{idx}!2026"),
                        created_at=base_time + timedelta(days=idx),
                    )
                )
            await s.commit()

        # 5-password history check: newest 5 rejected, oldest 6th allowed
        async with factory() as s:
            await s.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
            with pytest.raises(ValidationError, match="previous 5 passwords"):
                await validate_password_history(s, user_id, "HistPass#5!2026", depth=5)
            await validate_password_history(s, user_id, "HistPass#0!2026", depth=5)

        # 1. Valid refresh rotation
        async with factory() as s:
            _, raw_t1 = await session_svc.create_session(
                s,
                user_id=user_id,
                ip_address="127.0.0.1",
                user_agent="pytest",
                settings=runtime_settings,
            )
            await s.commit()

        async with factory() as s:
            _, _s2, raw_t2 = await session_svc.rotate_refresh_token(
                s,
                raw_refresh_token=raw_t1,
                ip_address="127.0.0.1",
                user_agent="pytest",
                settings=runtime_settings,
            )

        # 2. Replay of old t1 revokes entire family (t2 becomes invalid too!)
        async with factory() as s:
            with pytest.raises(UnauthorizedError, match="reuse detected"):
                await session_svc.rotate_refresh_token(
                    s,
                    raw_refresh_token=raw_t1,
                    ip_address="127.0.0.1",
                    user_agent="attacker",
                    settings=runtime_settings,
                )

        async with factory() as s:
            with pytest.raises(UnauthorizedError):
                await session_svc.rotate_refresh_token(
                    s,
                    raw_refresh_token=raw_t2,
                    ip_address="127.0.0.1",
                    user_agent="pytest",
                    settings=runtime_settings,
                )

        # 3. Concurrent refresh race condition: two simultaneous calls on same token
        async with factory() as s:
            _, raw_concurrent = await session_svc.create_session(
                s,
                user_id=user_id,
                ip_address="127.0.0.1",
                user_agent="pytest",
                settings=runtime_settings,
            )
            await s.commit()

        async def _try_rotate() -> str:
            async with factory() as concurrent_sess:
                _, _, next_tok = await session_svc.rotate_refresh_token(
                    concurrent_sess,
                    raw_refresh_token=raw_concurrent,
                    ip_address="127.0.0.1",
                    user_agent="pytest-race",
                    settings=runtime_settings,
                )
                return next_tok

        race_results = await asyncio.gather(_try_rotate(), _try_rotate(), return_exceptions=True)
        successes = [r for r in race_results if isinstance(r, str)]
        failures = [r for r in race_results if isinstance(r, UnauthorizedError)]
        assert len(successes) == 1
        assert len(failures) == 1

        # 4. Expired refresh, logout, logout-all, and session-specific revocation
        async with factory() as s:
            await s.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
            exp_sess, raw_exp = await session_svc.create_session(
                s,
                user_id=user_id,
                ip_address="127.0.0.1",
                user_agent="pytest",
                settings=runtime_settings,
            )
            exp_sess.expires_at = datetime.now(UTC) - timedelta(minutes=1)
            await s.commit()

        async with factory() as s:
            with pytest.raises(UnauthorizedError, match="expired"):
                await session_svc.rotate_refresh_token(
                    s,
                    raw_refresh_token=raw_exp,
                    ip_address="127.0.0.1",
                    user_agent="pytest",
                    settings=runtime_settings,
                )

        async with factory() as s:
            _s_out, raw_out = await session_svc.create_session(
                s,
                user_id=user_id,
                ip_address="127.0.0.1",
                user_agent="pytest",
                settings=runtime_settings,
            )
            s_keep, raw_keep = await session_svc.create_session(
                s,
                user_id=user_id,
                ip_address="127.0.0.1",
                user_agent="pytest",
                settings=runtime_settings,
            )
            await s.commit()
            await session_svc.revoke_by_refresh_token(s, raw_refresh_token=raw_out)
            await session_svc.revoke_session_by_id(s, user_id=user_id, session_id=s_keep.id)

        for dead_token in (raw_out, raw_keep):
            async with factory() as s:
                with pytest.raises(UnauthorizedError):
                    await session_svc.rotate_refresh_token(
                        s,
                        raw_refresh_token=dead_token,
                        ip_address="127.0.0.1",
                        user_agent="pytest",
                        settings=runtime_settings,
                    )

        async with factory() as s:
            _, raw_all = await session_svc.create_session(
                s,
                user_id=user_id,
                ip_address="127.0.0.1",
                user_agent="pytest",
                settings=runtime_settings,
            )
            await s.commit()
            assert await session_svc.revoke_all_user_sessions(s, user_id=user_id) >= 1

        async with factory() as s:
            with pytest.raises(UnauthorizedError):
                await session_svc.rotate_refresh_token(
                    s,
                    raw_refresh_token=raw_all,
                    ip_address="127.0.0.1",
                    user_agent="pytest",
                    settings=runtime_settings,
                )

        # 5. OTP lifecycle: +91 normalization, issue, cooldown, verify single-use, expiry
        phone = normalize_phone_e164("9876543210")
        assert phone == "+919876543210"
        unique_phone = f"+919{str(int(time.time() * 1000) % 10**9).zfill(9)}"

        async with factory() as s:
            otp_code = await otp_svc.issue_otp(
                s,
                target_identifier=unique_phone,
                channel="sms",
                purpose="phone_verify",
                user_id=user_id,
                client_ip="127.0.0.1",
                rate_limiter=limiter,
                settings=runtime_settings,
            )
            await s.commit()
            assert len(otp_code) == 6 and otp_code.isdigit()

        async with factory() as s:
            with pytest.raises(RateLimitExceededError):
                await otp_svc.issue_otp(
                    s,
                    target_identifier=unique_phone,
                    channel="sms",
                    purpose="phone_verify",
                    user_id=user_id,
                    client_ip="127.0.0.1",
                    rate_limiter=limiter,
                    settings=runtime_settings,
                )

        async with factory() as s:
            await otp_svc.verify_otp(
                s,
                target_identifier=unique_phone,
                purpose="phone_verify",
                code=otp_code,
                settings=runtime_settings,
            )
            await s.commit()

        # Single-use: second verification of same OTP must fail
        async with factory() as s:
            with pytest.raises(ValidationError):
                await otp_svc.verify_otp(
                    s,
                    target_identifier=unique_phone,
                    purpose="phone_verify",
                    code=otp_code,
                    settings=runtime_settings,
                )
    finally:
        # Clean up test records as migrator so testing DB stays tidy
        await fake_redis.aclose()
        await engine.dispose()

        if base_settings.test_migration_database_url:
            mig_settings = runtime_settings.model_copy(
                update={"database_url": base_settings.test_migration_database_url}
            )
            mig_engine = create_engine_from_settings(mig_settings)
            async with mig_engine.begin() as conn:
                await conn.execute(
                    text("DELETE FROM otp_verifications WHERE user_id = :uid"),
                    {"uid": str(user_id)},
                )
                await conn.execute(
                    text("DELETE FROM password_history WHERE user_id = :uid"),
                    {"uid": str(user_id)},
                )
                await conn.execute(
                    text("DELETE FROM user_sessions WHERE user_id = :uid"),
                    {"uid": str(user_id)},
                )
                # security_events is immutable (no UPDATE/DELETE); soft-deactivate test user.
                await conn.execute(
                    text(
                        "UPDATE users SET status = 'deactivated', deleted_at = now() "
                        "WHERE id = :uid"
                    ),
                    {"uid": str(user_id)},
                )
            await mig_engine.dispose()
