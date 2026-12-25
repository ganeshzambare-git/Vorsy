"""Phase 5 tests for MSG91, Amazon SES adapters, provider wiring, and log secret hygiene."""

import json
import uuid
from collections.abc import AsyncIterator
from unittest.mock import MagicMock, patch

import fakeredis.aioredis
import httpx
import pytest
from app.core.config import Settings
from app.core.jwt import generate_rsa_keypair
from app.core.mfa import generate_mfa_encryption_key
from app.db.session import create_engine_from_settings, get_db_session
from app.exceptions import ServiceUnavailableError
from app.integrations.msg91_client import Msg91Client, SmsDeliveryReceipt
from app.integrations.ses_client import EmailDeliveryReceipt, SesClient
from app.main import create_app
from botocore.exceptions import ClientError, NoCredentialsError
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker


async def test_msg91_client_delivery_errors_and_zero_secret_logging(
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Verify MSG91 Flow API payload, error handling, and zero OTP/authkey log leakage."""
    caplog.set_level("INFO")
    secret_key = "msg91-super-secret-auth-key-value"
    otp_code = "749205"

    def _ok_handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["authkey"] == secret_key
        body = json.loads(request.content.decode())
        assert body["template_id"] == "DLT_TMPL_001"
        assert body["sender"] == "VORKSY"
        assert body["recipients"][0]["mobiles"] == "919876543210"
        assert body["recipients"][0]["var1"] == otp_code
        return httpx.Response(200, json={"type": "success", "request_id": "req-msg91-123"})

    settings = Settings(
        environment="production",
        secret_key="x" * 32,
        msg91_auth_key=secret_key,
        msg91_dlt_template_id="DLT_TMPL_001",
    )

    async with httpx.AsyncClient(transport=httpx.MockTransport(_ok_handler)) as mock_http:
        client = Msg91Client(settings, http_client=mock_http)
        receipt = await client.send_otp_sms(
            phone_e164="+919876543210",
            otp_code=otp_code,
            purpose="phone_verify",
        )
    assert receipt.accepted is True
    assert receipt.provider == "msg91"
    assert receipt.message_id == "req-msg91-123"

    # HTTP 429 rate limit
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(lambda _req: httpx.Response(429, json={"message": "limit"}))
    ) as rate_http:
        with pytest.raises(ServiceUnavailableError) as exc_rate:
            await Msg91Client(settings, http_client=rate_http).send_otp_sms(
                phone_e164="+919876543210",
                otp_code=otp_code,
                purpose="login_2fa",
            )
    assert exc_rate.value.code == "SMS_PROVIDER_RATE_LIMITED"

    # Timeout handling
    def _timeout_handler(_req: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out")

    async with httpx.AsyncClient(transport=httpx.MockTransport(_timeout_handler)) as timeout_http:
        with pytest.raises(ServiceUnavailableError) as exc_to:
            await Msg91Client(settings, http_client=timeout_http).send_otp_sms(
                phone_e164="+919876543210",
                otp_code=otp_code,
                purpose="password_reset",
            )
    assert exc_to.value.code == "SMS_PROVIDER_TIMEOUT"

    # Missing credentials: testing skips cleanly, production raises 503
    dev_settings = Settings(environment="testing", secret_key="x" * 32, msg91_auth_key="")
    dev_receipt = await Msg91Client(dev_settings).send_otp_sms(
        phone_e164="+919876543210", otp_code=otp_code, purpose="phone_verify"
    )
    assert dev_receipt.accepted is False
    assert dev_receipt.provider == "msg91_unconfigured"

    prod_missing = Settings(environment="production", secret_key="x" * 32, msg91_auth_key="")
    with pytest.raises(ServiceUnavailableError) as exc_prod:
        await Msg91Client(prod_missing).send_otp_sms(
            phone_e164="+919876543210", otp_code=otp_code, purpose="phone_verify"
        )
    assert exc_prod.value.code == "SMS_PROVIDER_UNAVAILABLE"

    joined_logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert otp_code not in joined_logs
    assert secret_key not in joined_logs
    assert "9876543210" not in joined_logs


async def test_ses_client_templates_errors_html_escaping_and_log_hygiene(
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Verify Amazon SES email templates, HTML escaping, error mapping, and zero OTP log leakage."""
    caplog.set_level("INFO")
    otp_code = "618394"
    mock_boto = MagicMock()
    mock_boto.send_email.return_value = {"MessageId": "ses-msg-999"}

    settings = Settings(
        environment="production",
        secret_key="y" * 32,
        ses_sender_email="no-reply@vorksy.in",
        ses_configuration_set="vorksy-prod-events",
    )
    ses = SesClient(settings, boto_ses_client=mock_boto)

    rec1 = await ses.send_registration_verification_email(
        to_email="user@example.com",
        full_name="Aarav <script>alert(1)</script>",
        otp_code=otp_code,
    )
    assert rec1.accepted is True
    assert rec1.message_id == "ses-msg-999"
    sent_html = mock_boto.send_email.call_args.kwargs["Message"]["Body"]["Html"]["Data"]
    assert "<script>" not in sent_html
    assert "&lt;script&gt;" in sent_html
    assert mock_boto.send_email.call_args.kwargs["ConfigurationSetName"] == "vorksy-prod-events"

    rec2 = await ses.send_password_reset_email(to_email="user@example.com", otp_code=otp_code)
    assert rec2.accepted is True

    rec3 = await ses.send_security_alert_email(
        to_email="user@example.com",
        event_summary="Password updated <img src=x>",
        ip_address="203.0.113.10",
    )
    assert rec3.accepted is True
    alert_html = mock_boto.send_email.call_args.kwargs["Message"]["Body"]["Html"]["Data"]
    assert "<img" not in alert_html

    # Throttling error
    mock_boto.send_email.side_effect = ClientError(
        {"Error": {"Code": "Throttling", "Message": "Maximum sending rate exceeded"}},
        "SendEmail",
    )
    with pytest.raises(ServiceUnavailableError) as exc_throttle:
        await ses.send_password_reset_email(to_email="user@example.com", otp_code=otp_code)
    assert exc_throttle.value.code == "EMAIL_PROVIDER_RATE_LIMITED"

    # MessageRejected error
    mock_boto.send_email.side_effect = ClientError(
        {"Error": {"Code": "MessageRejected", "Message": "Address blacklisted"}},
        "SendEmail",
    )
    with pytest.raises(ServiceUnavailableError) as exc_rej:
        await ses.send_registration_verification_email(
            to_email="user@example.com", full_name="Test", otp_code=otp_code
        )
    assert exc_rej.value.code == "EMAIL_PROVIDER_REJECTED"

    # NoCredentialsError in testing vs production
    mock_boto.send_email.side_effect = NoCredentialsError()
    dev_ses = SesClient(
        Settings(environment="testing", secret_key="y" * 32),
        boto_ses_client=mock_boto,
    )
    dev_res = await dev_ses.send_password_reset_email(
        to_email="user@example.com", otp_code=otp_code
    )
    assert dev_res.accepted is False
    assert dev_res.provider == "ses_unconfigured"

    with pytest.raises(ServiceUnavailableError):
        await ses.send_password_reset_email(to_email="user@example.com", otp_code=otp_code)

    # Verify Settings AWS credentials are passed cleanly when configured in .env
    with patch("app.integrations.ses_client.boto3.client") as mock_boto_factory:
        env_ses = SesClient(
            Settings(
                environment="production",
                secret_key="y" * 32,
                aws_region="ap-south-1",
                aws_access_key_id="test-access-key-id",
                aws_secret_access_key="test-secret-access-key",
            )
        )
        env_ses._get_client()
        assert mock_boto_factory.call_args.kwargs["aws_access_key_id"] == "test-access-key-id"
        assert (
            mock_boto_factory.call_args.kwargs["aws_secret_access_key"]
            == "test-secret-access-key"
        )

    joined_logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert otp_code not in joined_logs
    assert "user@example.com" not in joined_logs


@pytest.fixture
async def phase5_api_env() -> AsyncIterator[
    tuple[AsyncClient, async_sessionmaker[AsyncSession], list[uuid.UUID], MagicMock, MagicMock]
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
            "jwt_active_kid": "vorksy-p5-k1",
            "mfa_encryption_key": generate_mfa_encryption_key(),
            "hibp_enabled": True,
            "hibp_fail_open": True,
            "redis_required": True,
            "login_ip_limit_count": 30,
            "otp_phone_limit_count": 20,
        }
    )

    engine = create_engine_from_settings(app_settings)
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    fake_redis = fakeredis.aioredis.FakeRedis(decode_responses=True)

    mock_sms = MagicMock()
    mock_sms.send_otp_sms = MagicMock()

    async def _sms_send(*, phone_e164: str, otp_code: str, purpose: str) -> SmsDeliveryReceipt:
        mock_sms.send_otp_sms(phone_e164=phone_e164, otp_code=otp_code, purpose=purpose)
        return SmsDeliveryReceipt(provider="mock_msg91", message_id="mock-sms-1", accepted=True)

    mock_email = MagicMock()

    async def _email_reset(
        *, to_email: str, otp_code: str, expires_minutes: int = 5
    ) -> EmailDeliveryReceipt:
        mock_email.send_password_reset_email(
            to_email=to_email, otp_code=otp_code, expires_minutes=expires_minutes
        )
        return EmailDeliveryReceipt(provider="mock_ses", message_id="mock-ses-1", accepted=True)

    async def _email_alert(
        *, to_email: str, event_summary: str, ip_address: str | None = None
    ) -> EmailDeliveryReceipt:
        mock_email.send_security_alert_email(
            to_email=to_email, event_summary=event_summary, ip_address=ip_address
        )
        return EmailDeliveryReceipt(provider="mock_ses", message_id="mock-ses-2", accepted=True)

    sms_wrapper = MagicMock()
    sms_wrapper.send_otp_sms = _sms_send

    email_wrapper = MagicMock()
    email_wrapper.send_password_reset_email = _email_reset
    email_wrapper.send_security_alert_email = _email_alert

    app = create_app(custom_settings=app_settings)
    app.state.db_engine = engine
    app.state.redis_client = fake_redis
    app.state.sms_client = sms_wrapper
    app.state.email_client = email_wrapper

    async def _override_db() -> AsyncIterator[AsyncSession]:
        async with factory() as sess:
            try:
                yield sess
            except Exception:
                await sess.rollback()
                raise

    app.dependency_overrides[get_db_session] = _override_db
    created_ids: list[uuid.UUID] = []

    transport = ASGITransport(app=app)
    async with AsyncClient(
        transport=transport,
        base_url="http://testserver",
        headers={"Origin": "http://localhost:3000"},
    ) as client:
        try:
            yield client, factory, created_ids, mock_sms, mock_email
        finally:
            await fake_redis.aclose()
            await engine.dispose()
            if base_settings.test_migration_database_url and created_ids:
                mig_settings = app_settings.model_copy(
                    update={"database_url": base_settings.test_migration_database_url}
                )
                mig_engine = create_engine_from_settings(mig_settings)
                async with mig_engine.begin() as conn:
                    for uid in created_ids:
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
                            text(
                                "UPDATE users SET status = 'deactivated', deleted_at = now() "
                                "WHERE id = :u"
                            ),
                            {"u": str(uid)},
                        )
                await mig_engine.dispose()


async def test_auth_api_provider_wiring_and_no_sensitive_logs(
    phase5_api_env: tuple[
        AsyncClient, async_sessionmaker[AsyncSession], list[uuid.UUID], MagicMock, MagicMock
    ],
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Verify auth routes wire SMS/email providers without logging sensitive secrets."""
    caplog.set_level("INFO")
    client, _factory, created_ids, mock_sms, mock_email = phase5_api_env
    unique = uuid.uuid4().hex[:8]
    email = f"p5-{unique}@example.com"
    phone = f"+9191{int(unique, 16) % 100000000:08d}"
    pw1 = "Vorksy#Phase5FirstPass2026!"
    pw2 = "Vorksy#Phase5SecondPass2026!"

    with patch("app.core.security.check_password_breached", return_value=False):
        reg_resp = await client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Phase Five User",
                "email": email,
                "phone": phone,
                "password": pw1,
                "confirm_password": pw1,
                "account_type": "client",
                "accepted_terms": True,
            },
        )
    assert reg_resp.status_code == 201
    user_id = uuid.UUID(reg_resp.json()["user_id"])
    created_ids.append(user_id)

    mock_sms.send_otp_sms.assert_called_once()
    reg_otp = mock_sms.send_otp_sms.call_args.kwargs["otp_code"]
    assert len(reg_otp) == 6
    assert mock_sms.send_otp_sms.call_args.kwargs["phone_e164"] == phone

    verify_resp = await client.post(
        "/api/v1/auth/verify-otp",
        json={"identifier": phone, "purpose": "phone_verify", "code": reg_otp},
    )
    assert verify_resp.status_code == 200

    login_resp = await client.post(
        "/api/v1/auth/login",
        json={"identifier": email, "password": pw1},
    )
    assert login_resp.status_code == 200
    access_token = login_resp.json()["access_token"]

    # Email password recovery invokes SES adapter + reset sends security alert email
    forgot_resp = await client.post(
        "/api/v1/auth/forgot-password",
        json={"identifier": email},
    )
    assert forgot_resp.status_code == 200
    mock_email.send_password_reset_email.assert_called_once()
    reset_otp = mock_email.send_password_reset_email.call_args.kwargs["otp_code"]

    with patch("app.core.security.check_password_breached", return_value=False):
        reset_resp = await client.post(
            "/api/v1/auth/reset-password",
            json={
                "identifier": email,
                "code": reset_otp,
                "new_password": pw2,
                "confirm_password": pw2,
            },
        )
    assert reset_resp.status_code == 200
    mock_email.send_security_alert_email.assert_called_once()

    # Check DB state via auth RLS context and verify logs omit all secrets
    async with _factory() as sess:
        await sess.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
        db_user = (
            await sess.execute(
                select(text("status")).select_from(text("users")).where(text("id = :u")),
                {"u": str(user_id)},
            )
        ).scalar_one_or_none()
        assert db_user == "active"

    joined_logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert pw1 not in joined_logs
    assert pw2 not in joined_logs
    assert reg_otp not in joined_logs
    assert reset_otp not in joined_logs
    assert access_token not in joined_logs
    assert "$argon2id$" not in joined_logs
