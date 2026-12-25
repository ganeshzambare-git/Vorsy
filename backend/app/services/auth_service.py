"""Core authentication, OTP, password recovery, admin MFA, and RBAC service."""

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import insert, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.firebase import FirebaseAdminVerifier, FirebaseTokenVerifier
from app.core.jwt import create_access_token
from app.core.logging import get_logger
from app.core.mfa import (
    build_provisioning_uri,
    consume_recovery_code,
    decrypt_totp_secret,
    encrypt_totp_secret,
    generate_recovery_codes,
    generate_totp_secret,
    hash_recovery_code,
    verify_totp_code,
)
from app.core.rate_limit import RateLimiter
from app.core.security import (
    check_password_breached,
    hash_password,
    validate_password_history,
    validate_password_strength,
    verify_password,
)
from app.dependencies.auth import load_user_rbac
from app.exceptions import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    ServiceUnavailableError,
    UnauthorizedError,
    ValidationError,
)
from app.integrations.msg91_client import Msg91Client, SmsProvider
from app.integrations.ses_client import EmailProvider, SesClient
from app.models.identity import PasswordHistory, SecurityEvent, User, UserSession
from app.models.marketplace import Category
from app.models.profiles import ClientProfile, FreelancerProfile
from app.models.rbac_audit import AdminRole, AuditLog, UserAdminRole
from app.schemas.auth import (
    ROLE_DISPLAY_LABELS,
    AdminMfaEnableResponse,
    AdminMfaSetupResponse,
    RegisterRequest,
    RegisterResponse,
    UserSummary,
)
from app.services.otp_service import OtpService, normalize_phone_e164
from app.services.session_service import SessionService

SPECIALIZATION_TO_CATEGORY_SLUG: dict[str, str] = {
    "electrical": "electrical",
    "media_production": "media-production",
    "it_solutions": "it-solutions",
}

logger = get_logger(__name__)

# Precomputed valid Argon2id hash used to equalize timing when a login identifier is unknown.
_DUMMY_ARGON2_HASH = hash_password("Vorksy#DummyTimingEqualizer2026!")


async def _set_auth_rls(session: AsyncSession, *, user_id: uuid.UUID | None = None) -> None:
    await session.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))
    if user_id is not None:
        await session.execute(
            text("SELECT set_config('app.current_user_id', :uid, true)"),
            {"uid": str(user_id)},
        )


def _looks_like_email(identifier: str) -> bool:
    return "@" in identifier


async def _record_audit_log(
    session: AsyncSession,
    *,
    actor_user_id: uuid.UUID | None,
    actor_role: str,
    action: str,
    entity_type: str,
    entity_id: uuid.UUID | None,
    ip_address: str | None = None,
    after_state: dict[str, Any] | None = None,
) -> None:
    """Append an audit entry without RETURNING so strict SELECT RLS on audit_logs stays intact."""
    await session.execute(
        insert(AuditLog).values(
            actor_user_id=actor_user_id,
            actor_role=actor_role,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            ip_address=ip_address,
            after_state=after_state,
        )
    )


class AuthService:
    """Implements Track A authentication, session, MFA, and RBAC operations."""

    def __init__(
        self,
        *,
        sms_client: SmsProvider | None = None,
        email_client: EmailProvider | None = None,
    ) -> None:
        self._sessions = SessionService()
        self._otp = OtpService()
        self._sms_client = sms_client
        self._email_client = email_client

    async def _get_worker_specialization(
        self, session: AsyncSession, user: User
    ) -> str | None:
        if user.account_type != "freelancer":
            return None
        return (
            await session.execute(
                select(FreelancerProfile.worker_specialization).where(
                    FreelancerProfile.user_id == user.id
                )
            )
        ).scalar_one_or_none()

    async def build_user_summary(
        self,
        session: AsyncSession,
        user: User,
        *,
        mfa_verified: bool = False,
    ) -> UserSummary:
        roles, perms = (
            await load_user_rbac(session, user.id)
            if user.account_type == "admin"
            else ((), frozenset())
        )
        worker_spec = await self._get_worker_specialization(session, user)
        return UserSummary(
            id=user.id,
            email=user.email,
            phone_e164=user.phone_e164,
            full_name=user.full_name,
            account_type=user.account_type,
            role_label=ROLE_DISPLAY_LABELS.get(user.account_type, user.account_type),
            worker_specialization=worker_spec,
            status=user.status,
            mfa_enabled=user.mfa_enabled,
            mfa_verified=mfa_verified,
            admin_roles=list(roles),
            permissions=sorted(perms),
        )

    async def register_user(
        self,
        session: AsyncSession,
        *,
        payload: RegisterRequest,
        client_ip: str,
        rate_limiter: RateLimiter,
        settings: Settings,
        sms_client: SmsProvider | None = None,
    ) -> tuple[RegisterResponse, str]:
        """Register a client or freelancer, store Argon2id hash, profile, and issue phone OTP."""
        await rate_limiter.enforce(
            f"rl:register:ip:{client_ip}",
            limit=10,
            window_seconds=900,
            message="Too many registration attempts. Please try again later.",
        )

        validate_password_strength(payload.password, confirm_password=payload.confirm_password)
        if settings.hibp_enabled:
            is_breached = await check_password_breached(
                payload.password,
                fail_open=settings.hibp_fail_open,
                timeout_seconds=settings.hibp_timeout_seconds,
            )
            if is_breached:
                raise ValidationError(
                    "This password has appeared in a known data breach. Choose another password.",
                    code="PASSWORD_BREACHED",
                )

        normalized_email = str(payload.email).strip().lower()
        normalized_phone = normalize_phone_e164(payload.phone)

        await _set_auth_rls(session)
        existing = (
            await session.execute(
                select(User).where(
                    or_(
                        text("lower(email) = :em"),
                        User.phone_e164 == normalized_phone,
                    )
                ),
                {"em": normalized_email},
            )
        ).scalar_one_or_none()
        if existing is not None:
            raise ConflictError(
                "An account with this email or mobile number already exists.",
                code="ACCOUNT_ALREADY_EXISTS",
            )

        pw_hash = hash_password(payload.password)
        new_user = User(
            email=normalized_email,
            phone_e164=normalized_phone,
            password_hash=pw_hash,
            account_type=payload.account_type,
            full_name=payload.full_name.strip(),
            status="pending_verification",
        )
        session.add(new_user)
        await session.flush()

        await _set_auth_rls(session, user_id=new_user.id)
        session.add(PasswordHistory(user_id=new_user.id, password_hash=pw_hash))

        if payload.account_type == "client":
            session.add(ClientProfile(user_id=new_user.id, display_name=new_user.full_name))
        else:
            spec_code = payload.worker_specialization
            cat_id = None
            if spec_code:
                cat_slug = SPECIALIZATION_TO_CATEGORY_SLUG.get(spec_code)
                if cat_slug:
                    cat_id = (
                        await session.execute(
                            select(Category.id).where(Category.slug == cat_slug)
                        )
                    ).scalar_one_or_none()
            session.add(
                FreelancerProfile(
                    user_id=new_user.id,
                    headline=f"{new_user.full_name} — Service Professional",
                    primary_category_id=cat_id,
                    worker_specialization=spec_code,
                    specialization_locked=True,
                )
            )

        otp_code = await self._otp.issue_otp(
            session,
            target_identifier=normalized_phone,
            channel="sms",
            purpose="phone_verify",
            user_id=new_user.id,
            client_ip=client_ip,
            rate_limiter=rate_limiter,
            settings=settings,
        )

        await _record_audit_log(
            session,
            actor_user_id=new_user.id,
            actor_role=new_user.account_type,
            action="user.registered",
            entity_type="user",
            entity_id=new_user.id,
            ip_address=client_ip,
            after_state={"account_type": new_user.account_type, "status": new_user.status},
        )
        sms_provider = sms_client or self._sms_client or Msg91Client(settings)
        await sms_provider.send_otp_sms(
            phone_e164=normalized_phone,
            otp_code=otp_code,
            purpose="phone_verify",
        )
        await session.commit()

        logger.info("user_registered", user_id=str(new_user.id), account_type=new_user.account_type)
        return (
            RegisterResponse(
                user_id=new_user.id,
                account_type=payload.account_type,
                role_label=ROLE_DISPLAY_LABELS.get(new_user.account_type, new_user.account_type),
                worker_specialization=payload.worker_specialization,
                status=new_user.status,
                verification_channel="sms",
                message="Account created. Enter the 6-digit OTP sent to your mobile number.",
            ),
            otp_code,
        )

    async def send_otp(
        self,
        session: AsyncSession,
        *,
        identifier: str,
        channel: str,
        purpose: str,
        client_ip: str,
        rate_limiter: RateLimiter,
        settings: Settings,
        sms_client: SmsProvider | None = None,
        email_client: EmailProvider | None = None,
    ) -> str | None:
        """Issue an OTP for registration, login, or password recovery."""
        await _set_auth_rls(session)
        if _looks_like_email(identifier):
            norm_id = identifier.strip().lower()
            user = (
                await session.execute(
                    select(User).where(text("lower(email) = :em")),
                    {"em": norm_id},
                )
            ).scalar_one_or_none()
        else:
            norm_id = normalize_phone_e164(identifier)
            user = (
                await session.execute(select(User).where(User.phone_e164 == norm_id))
            ).scalar_one_or_none()

        # Prevent account enumeration during password reset requests.
        if purpose == "password_reset" and user is None:
            await rate_limiter.enforce(
                f"rl:otp:ip:{client_ip}",
                limit=10,
                window_seconds=900,
                message="Too many requests from this IP address.",
            )
            return None

        target = norm_id
        if channel == "sms" and user is not None and user.phone_e164:
            target = user.phone_e164

        otp_code = await self._otp.issue_otp(
            session,
            target_identifier=target,
            channel=channel,
            purpose=purpose,
            user_id=user.id if user else None,
            client_ip=client_ip,
            rate_limiter=rate_limiter,
            settings=settings,
        )
        if channel == "sms":
            sms_provider = sms_client or self._sms_client or Msg91Client(settings)
            await sms_provider.send_otp_sms(
                phone_e164=target,
                otp_code=otp_code,
                purpose=purpose,
            )
        elif channel == "email":
            email_provider = email_client or self._email_client or SesClient(settings)
            expires_minutes = max(1, settings.otp_expire_seconds // 60)
            if purpose == "password_reset":
                await email_provider.send_password_reset_email(
                    to_email=target,
                    otp_code=otp_code,
                    expires_minutes=expires_minutes,
                )
            else:
                await email_provider.send_registration_verification_email(
                    to_email=target,
                    full_name=user.full_name if user else "VORKSY User",
                    otp_code=otp_code,
                    expires_minutes=expires_minutes,
                )
        await session.commit()
        return otp_code

    async def verify_otp(
        self,
        session: AsyncSession,
        *,
        identifier: str,
        purpose: str,
        code: str,
        settings: Settings,
    ) -> None:
        """Verify an OTP and activate pending accounts for phone/email verification."""
        await _set_auth_rls(session)
        is_phone = not _looks_like_email(identifier)
        record = await self._otp.verify_otp(
            session,
            target_identifier=identifier,
            purpose=purpose,
            code=code,
            settings=settings,
            is_phone=is_phone,
        )
        now = datetime.now(UTC)

        if purpose in {"phone_verify", "email_verify"}:
            user = None
            if record.user_id is not None:
                user = (
                    await session.execute(select(User).where(User.id == record.user_id))
                ).scalar_one_or_none()
            elif is_phone:
                user = (
                    await session.execute(
                        select(User).where(User.phone_e164 == record.target_identifier)
                    )
                ).scalar_one_or_none()
            else:
                user = (
                    await session.execute(
                        select(User).where(text("lower(email) = :em")),
                        {"em": record.target_identifier},
                    )
                ).scalar_one_or_none()

            if user is not None:
                if purpose == "phone_verify":
                    user.phone_verified_at = now
                else:
                    user.email_verified_at = now
                if user.status == "pending_verification":
                    user.status = "active"

        await session.commit()

    async def login(
        self,
        session: AsyncSession,
        *,
        identifier: str,
        password: str,
        client_ip: str,
        user_agent: str | None,
        rate_limiter: RateLimiter,
        settings: Settings,
        expected_account_type: str | None = None,
        expected_worker_specialization: str | None = None,
    ) -> tuple[User, UserSession, str, str, UserSummary]:
        """Authenticate user by email or phone, issue RS256 access token & refresh session."""
        await rate_limiter.enforce(
            f"rl:login:ip:{client_ip}",
            limit=settings.login_ip_limit_count,
            window_seconds=settings.login_ip_limit_window_seconds,
            message="Too many login attempts. Please wait a minute before trying again.",
        )

        await _set_auth_rls(session)
        clean_id = identifier.strip()
        if _looks_like_email(clean_id):
            user = (
                await session.execute(
                    select(User).where(text("lower(email) = :em")),
                    {"em": clean_id.lower()},
                )
            ).scalar_one_or_none()
        else:
            try:
                norm_phone = normalize_phone_e164(clean_id)
            except ValidationError:
                verify_password(password, _DUMMY_ARGON2_HASH)
                raise UnauthorizedError(
                    "Invalid credentials.", code="INVALID_CREDENTIALS"
                ) from None
            user = (
                await session.execute(select(User).where(User.phone_e164 == norm_phone))
            ).scalar_one_or_none()

        if user is None:
            verify_password(password, _DUMMY_ARGON2_HASH)
            session.add(
                SecurityEvent(
                    user_id=None,
                    event_type="login_failed",
                    ip_address=client_ip,
                    user_agent=user_agent[:512] if user_agent else None,
                    metadata_json={"reason": "unknown_identifier"},
                )
            )
            await session.commit()
            raise UnauthorizedError("Invalid credentials.", code="INVALID_CREDENTIALS")

        if not user.password_hash:
            verify_password(password, _DUMMY_ARGON2_HASH)
            session.add(
                SecurityEvent(
                    user_id=user.id,
                    event_type="login_failed",
                    ip_address=client_ip,
                    user_agent=user_agent[:512] if user_agent else None,
                    metadata_json={"reason": "federated_account_password_login"},
                )
            )
            await session.commit()
            raise UnauthorizedError("Invalid credentials.", code="INVALID_CREDENTIALS")

        if not verify_password(password, user.password_hash):
            session.add(
                SecurityEvent(
                    user_id=user.id,
                    event_type="login_failed",
                    ip_address=client_ip,
                    user_agent=user_agent[:512] if user_agent else None,
                    metadata_json={"reason": "invalid_password"},
                )
            )
            await session.commit()
            raise UnauthorizedError("Invalid credentials.", code="INVALID_CREDENTIALS")

        if user.deleted_at is not None or user.status in {"suspended", "locked", "deactivated"}:
            raise ForbiddenError("Account is currently disabled.", code="ACCOUNT_DISABLED")

        if user.status == "pending_verification":
            raise ForbiddenError(
                "Please verify your mobile number before signing in.",
                code="VERIFICATION_REQUIRED",
            )

        if expected_account_type is not None and user.account_type != expected_account_type:
            session.add(
                SecurityEvent(
                    user_id=user.id,
                    event_type="login_failed",
                    ip_address=client_ip,
                    user_agent=user_agent[:512] if user_agent else None,
                    metadata_json={
                        "reason": "cross_role_login_blocked",
                        "expected_role": expected_account_type,
                        "actual_role": user.account_type,
                    },
                )
            )
            await _record_audit_log(
                session,
                actor_user_id=user.id,
                actor_role=user.account_type,
                action="auth.cross_role_login_blocked",
                entity_type="user",
                entity_id=user.id,
                ip_address=client_ip,
                after_state={"expected_role": expected_account_type},
            )
            await session.commit()
            raise ForbiddenError(
                "Account role mismatch. Please sign in through the matching portal option.",
                code="PORTAL_ROLE_MISMATCH",
            )

        worker_spec = await self._get_worker_specialization(session, user)
        if (
            user.account_type == "freelancer"
            and expected_worker_specialization is not None
            and worker_spec is not None
            and worker_spec != expected_worker_specialization
        ):
            session.add(
                SecurityEvent(
                    user_id=user.id,
                    event_type="login_failed",
                    ip_address=client_ip,
                    user_agent=user_agent[:512] if user_agent else None,
                    metadata_json={
                        "reason": "cross_specialization_login_blocked",
                        "expected_specialization": expected_worker_specialization,
                        "actual_specialization": worker_spec,
                    },
                )
            )
            await _record_audit_log(
                session,
                actor_user_id=user.id,
                actor_role=user.account_type,
                action="auth.cross_specialization_login_blocked",
                entity_type="user",
                entity_id=user.id,
                ip_address=client_ip,
                after_state={"expected_specialization": expected_worker_specialization},
            )
            await session.commit()
            raise ForbiddenError(
                "Selected specialization does not match your registered worker profile.",
                code="SPECIALIZATION_MISMATCH",
            )

        now = datetime.now(UTC)
        user.last_login_at = now
        db_session, raw_refresh = await self._sessions.create_session(
            session,
            user_id=user.id,
            ip_address=client_ip,
            user_agent=user_agent,
            settings=settings,
            mfa_verified_at=None,
            step_up_verified_at=None,
        )
        session.add(
            SecurityEvent(
                user_id=user.id,
                event_type="login_success",
                ip_address=client_ip,
                user_agent=user_agent[:512] if user_agent else None,
                metadata_json={"session_id": str(db_session.id)},
            )
        )

        mfa_verified = not (user.account_type == "admin" and user.mfa_enabled)
        access_token = create_access_token(
            user_id=user.id,
            role=user.account_type,
            session_id=db_session.id,
            mfa_verified=mfa_verified,
            worker_specialization=worker_spec,
            settings=settings,
        )
        summary = await self.build_user_summary(session, user, mfa_verified=mfa_verified)
        await session.commit()
        return user, db_session, access_token, raw_refresh, summary

    async def authenticate_with_firebase(
        self,
        session: AsyncSession,
        *,
        id_token: str,
        mode: str,
        expected_account_type: str | None,
        expected_worker_specialization: str | None,
        full_name: str | None,
        phone: str | None,
        accepted_terms: bool,
        client_ip: str,
        user_agent: str | None,
        rate_limiter: RateLimiter,
        settings: Settings,
        firebase_verifier: FirebaseTokenVerifier | None = None,
    ) -> tuple[User, UserSession, str, str, UserSummary]:
        """Verify Firebase ID token server-side, link or onboard user, and mint VORKSY session."""
        await rate_limiter.enforce(
            f"rl:firebase_auth:ip:{client_ip}",
            limit=max(10, settings.login_ip_limit_count * 2),
            window_seconds=settings.login_ip_limit_window_seconds,
            message="Too many authentication attempts. Please try again shortly.",
        )

        verifier = firebase_verifier or FirebaseAdminVerifier()
        identity = verifier.verify_id_token(id_token=id_token, settings=settings)

        if not identity.email_verified:
            raise ForbiddenError(
                "Verify your email address before signing in with Firebase.",
                code="EMAIL_VERIFICATION_REQUIRED",
            )

        await _set_auth_rls(session)
        user = (
            await session.execute(select(User).where(User.firebase_uid == identity.uid))
        ).scalar_one_or_none()

        if user is None:
            user = (
                await session.execute(
                    select(User).where(text("lower(email) = :em")),
                    {"em": identity.email.lower()},
                )
            ).scalar_one_or_none()
            if user is not None:
                if user.account_type == "admin" and identity.provider in {"google", "github"}:
                    session.add(
                        SecurityEvent(
                            user_id=user.id,
                            event_type="login_failed",
                            ip_address=client_ip,
                            user_agent=user_agent[:512] if user_agent else None,
                            metadata_json={
                                "reason": "admin_sso_blocked",
                                "provider": identity.provider,
                            },
                        )
                    )
                    await _record_audit_log(
                        session,
                        actor_user_id=user.id,
                        actor_role="admin",
                        action="auth.admin_sso_blocked",
                        entity_type="user",
                        entity_id=user.id,
                        ip_address=client_ip,
                        after_state={"provider": identity.provider},
                    )
                    await session.commit()
                    raise ForbiddenError(
                        "Administrators must sign in via password and TOTP MFA.",
                        code="ADMIN_SSO_FORBIDDEN",
                    )
                if user.firebase_uid is not None and user.firebase_uid != identity.uid:
                    raise ConflictError(
                        "This email is already associated with a different identity.",
                        code="IDENTITY_CONFLICT",
                    )
                user.firebase_uid = identity.uid
                user.email_verified_at = user.email_verified_at or datetime.now(UTC)
                if user.auth_provider == "password":
                    user.auth_provider = "linked"
                if user.status == "pending_verification":
                    user.status = "active"
                await _record_audit_log(
                    session,
                    actor_user_id=user.id,
                    actor_role=user.account_type,
                    action="auth.firebase_linked",
                    entity_type="user",
                    entity_id=user.id,
                    ip_address=client_ip,
                    after_state={"provider": identity.provider},
                )

        if user is None:
            if expected_account_type == "admin":
                raise ForbiddenError(
                    "Public administrator registration is prohibited.",
                    code="ADMIN_REGISTRATION_FORBIDDEN",
                )
            if (
                expected_account_type not in {"client", "freelancer"}
                or (
                    expected_account_type == "freelancer"
                    and expected_worker_specialization is None
                )
                or not accepted_terms
            ):
                raise ValidationError(
                    "Select Customer or Worker (with specialization) and accept Terms "
                    "to complete registration.",
                    code="ONBOARDING_DETAILS_REQUIRED",
                )

            norm_phone: str | None = None
            if phone:
                norm_phone = normalize_phone_e164(phone)
                dup_phone = (
                    await session.execute(
                        select(User.id).where(User.phone_e164 == norm_phone)
                    )
                ).scalar_one_or_none()
                if dup_phone is not None:
                    raise ConflictError(
                        "An account with this mobile number already exists.",
                        code="ACCOUNT_ALREADY_EXISTS",
                    )

            resolved_name = (full_name or identity.name or identity.email.split("@")[0]).strip()
            now = datetime.now(UTC)
            user = User(
                email=identity.email.lower(),
                phone_e164=norm_phone,
                password_hash=None,
                firebase_uid=identity.uid,
                auth_provider=identity.provider,
                account_type=expected_account_type,
                full_name=resolved_name[:150],
                status="active",
                email_verified_at=now,
            )
            session.add(user)
            await session.flush()
            await _set_auth_rls(session, user_id=user.id)

            if expected_account_type == "client":
                session.add(ClientProfile(user_id=user.id, display_name=user.full_name))
            else:
                cat_slug = SPECIALIZATION_TO_CATEGORY_SLUG.get(expected_worker_specialization or "")
                cat_id = (
                    await session.execute(select(Category.id).where(Category.slug == cat_slug))
                ).scalar_one_or_none()
                session.add(
                    FreelancerProfile(
                        user_id=user.id,
                        headline=f"{user.full_name} — Service Professional",
                        primary_category_id=cat_id,
                        worker_specialization=expected_worker_specialization,
                        specialization_locked=True,
                    )
                )
            await _record_audit_log(
                session,
                actor_user_id=user.id,
                actor_role=user.account_type,
                action="user.firebase_registered",
                entity_type="user",
                entity_id=user.id,
                ip_address=client_ip,
                after_state={
                    "provider": identity.provider,
                    "account_type": user.account_type,
                    "mode": mode,
                },
            )

        if user.deleted_at is not None or user.status in {"suspended", "locked", "deactivated"}:
            raise ForbiddenError("Account is currently disabled.", code="ACCOUNT_DISABLED")

        if expected_account_type is not None and user.account_type != expected_account_type:
            session.add(
                SecurityEvent(
                    user_id=user.id,
                    event_type="login_failed",
                    ip_address=client_ip,
                    user_agent=user_agent[:512] if user_agent else None,
                    metadata_json={
                        "reason": "cross_role_login_blocked",
                        "expected_role": expected_account_type,
                        "actual_role": user.account_type,
                        "provider": identity.provider,
                    },
                )
            )
            await session.commit()
            raise ForbiddenError(
                "Account role mismatch. Please sign in through the matching portal option.",
                code="PORTAL_ROLE_MISMATCH",
            )

        worker_spec = await self._get_worker_specialization(session, user)
        if (
            user.account_type == "freelancer"
            and expected_worker_specialization is not None
            and worker_spec is not None
            and worker_spec != expected_worker_specialization
        ):
            session.add(
                SecurityEvent(
                    user_id=user.id,
                    event_type="login_failed",
                    ip_address=client_ip,
                    user_agent=user_agent[:512] if user_agent else None,
                    metadata_json={
                        "reason": "cross_specialization_login_blocked",
                        "expected_specialization": expected_worker_specialization,
                        "actual_specialization": worker_spec,
                        "provider": identity.provider,
                    },
                )
            )
            await session.commit()
            raise ForbiddenError(
                "Selected specialization does not match your registered worker profile.",
                code="SPECIALIZATION_MISMATCH",
            )

        now = datetime.now(UTC)
        user.last_login_at = now
        db_session, raw_refresh = await self._sessions.create_session(
            session,
            user_id=user.id,
            ip_address=client_ip,
            user_agent=user_agent,
            settings=settings,
            mfa_verified_at=None,
            step_up_verified_at=None,
        )
        session.add(
            SecurityEvent(
                user_id=user.id,
                event_type="login_success",
                ip_address=client_ip,
                user_agent=user_agent[:512] if user_agent else None,
                metadata_json={"session_id": str(db_session.id), "provider": identity.provider},
            )
        )
        mfa_verified = not (user.account_type == "admin" and user.mfa_enabled)
        access_token = create_access_token(
            user_id=user.id,
            role=user.account_type,
            session_id=db_session.id,
            mfa_verified=mfa_verified,
            worker_specialization=worker_spec,
            settings=settings,
        )
        summary = await self.build_user_summary(session, user, mfa_verified=mfa_verified)
        await session.commit()
        return user, db_session, access_token, raw_refresh, summary

    async def refresh_session(
        self,
        session: AsyncSession,
        *,
        raw_refresh_token: str,
        client_ip: str,
        user_agent: str | None,
        settings: Settings,
    ) -> tuple[User, UserSession, str, str, UserSummary]:
        """Rotate refresh token atomically and issue a fresh RS256 access token."""
        user, new_session, new_raw_refresh = await self._sessions.rotate_refresh_token(
            session,
            raw_refresh_token=raw_refresh_token,
            ip_address=client_ip,
            user_agent=user_agent,
            settings=settings,
        )
        mfa_verified = (
            new_session.mfa_verified_at is not None
            if (user.account_type == "admin" and user.mfa_enabled)
            else True
        )
        worker_spec = await self._get_worker_specialization(session, user)
        access_token = create_access_token(
            user_id=user.id,
            role=user.account_type,
            session_id=new_session.id,
            mfa_verified=mfa_verified,
            worker_specialization=worker_spec,
            settings=settings,
        )
        summary = await self.build_user_summary(session, user, mfa_verified=mfa_verified)
        return user, new_session, access_token, new_raw_refresh, summary

    async def forgot_password(
        self,
        session: AsyncSession,
        *,
        identifier: str,
        client_ip: str,
        rate_limiter: RateLimiter,
        settings: Settings,
        sms_client: SmsProvider | None = None,
        email_client: EmailProvider | None = None,
    ) -> str | None:
        """Start password recovery without revealing account existence."""
        await rate_limiter.enforce(
            f"rl:forgot:ip:{client_ip}",
            limit=max(5, settings.otp_phone_limit_count * 2),
            window_seconds=settings.otp_phone_limit_window_seconds,
            message="Too many password recovery requests. Please try again later.",
        )
        channel = "email" if _looks_like_email(identifier) else "sms"
        return await self.send_otp(
            session,
            identifier=identifier,
            channel=channel,
            purpose="password_reset",
            client_ip=client_ip,
            rate_limiter=rate_limiter,
            settings=settings,
            sms_client=sms_client,
            email_client=email_client,
        )

    async def reset_password(
        self,
        session: AsyncSession,
        *,
        identifier: str,
        code: str,
        new_password: str,
        confirm_password: str,
        client_ip: str,
        settings: Settings,
        email_client: EmailProvider | None = None,
    ) -> None:
        """Verify recovery OTP, enforce strength/HIBP/history, update hash, revoke sessions."""
        validate_password_strength(new_password, confirm_password=confirm_password)
        if settings.hibp_enabled:
            is_breached = await check_password_breached(
                new_password,
                fail_open=settings.hibp_fail_open,
                timeout_seconds=settings.hibp_timeout_seconds,
            )
            if is_breached:
                raise ValidationError(
                    "This password has appeared in a known data breach. Choose another password.",
                    code="PASSWORD_BREACHED",
                )

        await _set_auth_rls(session)
        is_phone = not _looks_like_email(identifier)
        record = await self._otp.verify_otp(
            session,
            target_identifier=identifier,
            purpose="password_reset",
            code=code,
            settings=settings,
            is_phone=is_phone,
        )

        user = (
            await session.execute(select(User).where(User.id == record.user_id))
        ).scalar_one_or_none()
        if user is None:
            raise ValidationError("Invalid or expired verification code.", code="OTP_INVALID")

        await validate_password_history(
            session,
            user.id,
            new_password,
            depth=settings.password_history_depth,
        )

        new_hash = hash_password(new_password)
        user.password_hash = new_hash
        session.add(PasswordHistory(user_id=user.id, password_hash=new_hash))
        session.add(
            SecurityEvent(
                user_id=user.id,
                event_type="password_changed",
                ip_address=client_ip,
                metadata_json={"via": "password_reset"},
            )
        )
        await self._sessions.revoke_all_user_sessions(
            session,
            user_id=user.id,
            reason="password_reset",
        )
        email_provider = email_client or self._email_client or SesClient(settings)
        try:
            await email_provider.send_security_alert_email(
                to_email=user.email,
                event_summary="Your account password was changed via password recovery.",
                ip_address=client_ip,
            )
        except ServiceUnavailableError:
            logger.warning("security_alert_email_failed", user_id=str(user.id))

    async def setup_admin_mfa(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        settings: Settings,
    ) -> AdminMfaSetupResponse:
        """Generate and encrypt a new TOTP secret for an administrator."""
        await _set_auth_rls(session, user_id=admin_user.id)
        secret = generate_totp_secret()
        admin_user.mfa_secret_encrypted = encrypt_totp_secret(secret, settings)
        admin_user.mfa_last_totp_step = None
        await session.commit()

        uri = build_provisioning_uri(
            secret,
            account_label=admin_user.email,
            issuer_name=settings.mfa_issuer_name,
        )
        return AdminMfaSetupResponse(
            provisioning_uri=uri,
            manual_entry_secret=secret,
            issuer=settings.mfa_issuer_name,
        )

    async def activate_admin_mfa(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        admin_session: UserSession,
        code: str,
        client_ip: str,
        settings: Settings,
    ) -> AdminMfaEnableResponse:
        """Verify first TOTP code, enable MFA, issue recovery codes, and mark session verified."""
        await _set_auth_rls(session, user_id=admin_user.id)
        if not admin_user.mfa_secret_encrypted:
            raise ValidationError("Run MFA setup before verification.", code="MFA_NOT_INITIALIZED")

        secret = decrypt_totp_secret(admin_user.mfa_secret_encrypted, settings)
        ok, step = verify_totp_code(
            secret,
            code,
            last_used_step=admin_user.mfa_last_totp_step,
        )
        if not ok or step is None:
            raise UnauthorizedError("Invalid TOTP verification code.", code="INVALID_TOTP")

        raw_codes = generate_recovery_codes(settings.mfa_recovery_code_count)
        hashed_codes = [hash_recovery_code(c, settings) for c in raw_codes]
        now = datetime.now(UTC)

        admin_user.mfa_enabled = True
        admin_user.mfa_last_totp_step = step
        admin_user.mfa_recovery_codes_hashes = hashed_codes
        admin_session.mfa_verified_at = now
        admin_session.step_up_verified_at = now

        session.add(
            SecurityEvent(
                user_id=admin_user.id,
                event_type="mfa_enabled",
                ip_address=client_ip,
                metadata_json={"session_id": str(admin_session.id)},
            )
        )
        await _record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="admin.mfa_enabled",
            entity_type="user",
            entity_id=admin_user.id,
            ip_address=client_ip,
        )
        await session.commit()
        return AdminMfaEnableResponse(
            mfa_enabled=True,
            recovery_codes=raw_codes,
            message="MFA enabled. Store these single-use recovery codes securely.",
        )

    async def verify_admin_mfa_challenge(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        admin_session: UserSession,
        code: str,
        client_ip: str,
        settings: Settings,
    ) -> tuple[str, UserSummary]:
        """Verify TOTP challenge for login completion or 5-minute step-up refresh."""
        await _set_auth_rls(session, user_id=admin_user.id)
        if not admin_user.mfa_enabled or not admin_user.mfa_secret_encrypted:
            raise ForbiddenError(
                "MFA is not enabled on this admin account.",
                code="MFA_NOT_ENABLED",
            )

        secret = decrypt_totp_secret(admin_user.mfa_secret_encrypted, settings)
        ok, step = verify_totp_code(
            secret,
            code,
            last_used_step=admin_user.mfa_last_totp_step,
        )
        if not ok or step is None:
            session.add(
                SecurityEvent(
                    user_id=admin_user.id,
                    event_type="login_failed",
                    ip_address=client_ip,
                    metadata_json={"reason": "invalid_totp"},
                )
            )
            await session.commit()
            raise UnauthorizedError("Invalid or replayed TOTP code.", code="INVALID_TOTP")

        now = datetime.now(UTC)
        admin_user.mfa_last_totp_step = step
        admin_session.mfa_verified_at = admin_session.mfa_verified_at or now
        admin_session.step_up_verified_at = now
        await _record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="admin.mfa_challenge_passed",
            entity_type="user_session",
            entity_id=admin_session.id,
            ip_address=client_ip,
        )
        access_token = create_access_token(
            user_id=admin_user.id,
            role="admin",
            session_id=admin_session.id,
            mfa_verified=True,
            settings=settings,
        )
        summary = await self.build_user_summary(session, admin_user, mfa_verified=True)
        await session.commit()
        return access_token, summary

    async def verify_admin_recovery_code(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        admin_session: UserSession,
        recovery_code: str,
        client_ip: str,
        settings: Settings,
    ) -> tuple[str, UserSummary]:
        """Consume a single-use admin recovery code and mark MFA verified."""
        await _set_auth_rls(session, user_id=admin_user.id)
        stored_hashes = list(admin_user.mfa_recovery_codes_hashes or [])
        matched, remaining = consume_recovery_code(recovery_code, stored_hashes, settings)
        if not matched:
            session.add(
                SecurityEvent(
                    user_id=admin_user.id,
                    event_type="login_failed",
                    ip_address=client_ip,
                    metadata_json={"reason": "invalid_recovery_code"},
                )
            )
            await session.commit()
            raise UnauthorizedError("Invalid recovery code.", code="INVALID_RECOVERY_CODE")

        now = datetime.now(UTC)
        admin_user.mfa_recovery_codes_hashes = remaining
        admin_session.mfa_verified_at = now
        admin_session.step_up_verified_at = now
        await _record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="admin.mfa_recovery_used",
            entity_type="user",
            entity_id=admin_user.id,
            ip_address=client_ip,
            after_state={"remaining_recovery_codes": len(remaining)},
        )
        access_token = create_access_token(
            user_id=admin_user.id,
            role="admin",
            session_id=admin_session.id,
            mfa_verified=True,
            settings=settings,
        )
        summary = await self.build_user_summary(session, admin_user, mfa_verified=True)
        await session.commit()
        return access_token, summary

    async def assign_admin_role(
        self,
        session: AsyncSession,
        *,
        actor_user: User,
        target_user_id: uuid.UUID,
        role_code: str,
        client_ip: str,
    ) -> None:
        """Assign an administrative role to a user and record an immutable audit log."""
        await _set_auth_rls(session, user_id=actor_user.id)
        target_user = (
            await session.execute(select(User).where(User.id == target_user_id))
        ).scalar_one_or_none()
        if target_user is None:
            raise NotFoundError("Target user not found.", code="USER_NOT_FOUND")
        if target_user.account_type != "admin":
            raise ValidationError(
                "Administrative roles may only be assigned to admin accounts.",
                code="TARGET_NOT_ADMIN",
            )

        role = (
            await session.execute(select(AdminRole).where(AdminRole.code == role_code))
        ).scalar_one_or_none()
        if role is None:
            raise NotFoundError("Admin role not found.", code="ROLE_NOT_FOUND")

        existing = (
            await session.execute(
                select(UserAdminRole).where(
                    UserAdminRole.user_id == target_user_id,
                    UserAdminRole.role_id == role.id,
                    UserAdminRole.revoked_at.is_(None),
                )
            )
        ).scalar_one_or_none()
        if existing is None:
            session.add(
                UserAdminRole(
                    user_id=target_user_id,
                    role_id=role.id,
                    assigned_by=actor_user.id,
                )
            )
        await _record_audit_log(
            session,
            actor_user_id=actor_user.id,
            actor_role="admin",
            action="admin.role_assigned",
            entity_type="user_admin_role",
            entity_id=target_user_id,
            ip_address=client_ip,
            after_state={"role_code": role_code},
        )
        await session.commit()

    async def update_worker_specialization(
        self,
        session: AsyncSession,
        *,
        actor_user: User,
        target_user_id: uuid.UUID,
        worker_specialization: str,
        reason: str,
        client_ip: str,
    ) -> None:
        """Admin-only update of a worker's locked specialization with mandatory audit log."""
        await _set_auth_rls(session, user_id=actor_user.id)
        await session.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        target_user = (
            await session.execute(select(User).where(User.id == target_user_id))
        ).scalar_one_or_none()
        if target_user is None or target_user.account_type != "freelancer":
            raise NotFoundError("Target worker account not found.", code="WORKER_NOT_FOUND")

        profile = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.user_id == target_user_id)
            )
        ).scalar_one_or_none()
        if profile is None:
            raise NotFoundError("Worker profile not found.", code="FREELANCER_PROFILE_NOT_FOUND")

        cat_slug = SPECIALIZATION_TO_CATEGORY_SLUG[worker_specialization]
        cat_id = (
            await session.execute(select(Category.id).where(Category.slug == cat_slug))
        ).scalar_one_or_none()

        previous_spec = profile.worker_specialization
        profile.worker_specialization = worker_specialization
        profile.primary_category_id = cat_id
        profile.specialization_locked = True

        await _record_audit_log(
            session,
            actor_user_id=actor_user.id,
            actor_role="admin",
            action="admin.worker_specialization_updated",
            entity_type="freelancer_profile",
            entity_id=profile.id,
            ip_address=client_ip,
            after_state={
                "target_user_id": str(target_user_id),
                "previous_specialization": previous_spec,
                "new_specialization": worker_specialization,
                "reason": reason,
            },
        )
        await session.commit()
