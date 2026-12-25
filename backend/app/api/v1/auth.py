"""Authentication, OTP, session rotation, password recovery, and admin MFA endpoints."""

import uuid

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.csrf import (
    REFRESH_COOKIE_NAME,
    clear_auth_cookies,
    generate_csrf_token,
    set_auth_cookies,
    validate_origin_and_csrf,
)
from app.core.firebase import FirebaseTokenVerifier
from app.core.rate_limit import RateLimiter
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_current_principal,
    get_rate_limiter,
    get_runtime_settings,
    require_admin_user,
)
from app.exceptions import UnauthorizedError
from app.integrations.msg91_client import SmsProvider
from app.integrations.ses_client import EmailProvider
from app.schemas.auth import (
    AdminMfaChallengeRequest,
    AdminMfaEnableResponse,
    AdminMfaRecoveryRequest,
    AdminMfaSetupResponse,
    AdminMfaVerifyRequest,
    AuthMessageResponse,
    FirebaseAuthRequest,
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    RegisterResponse,
    ResetPasswordRequest,
    SendOtpRequest,
    SessionSummaryResponse,
    TokenResponse,
    UserSummary,
    VerifyOtpRequest,
)
from app.services.auth_service import AuthService
from app.services.session_service import SessionService

router = APIRouter(prefix="/auth", tags=["auth"])
_auth_service = AuthService()
_session_service = SessionService()


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "127.0.0.1"


def _sms_client(request: Request) -> SmsProvider | None:
    return getattr(request.app.state, "sms_client", None)


def _email_client(request: Request) -> EmailProvider | None:
    return getattr(request.app.state, "email_client", None)


def _firebase_verifier(request: Request) -> FirebaseTokenVerifier | None:
    return getattr(request.app.state, "firebase_verifier", None)


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest,
    request: Request,
    db_session: AsyncSession = Depends(get_db_session),
    rate_limiter: RateLimiter = Depends(get_rate_limiter),
) -> RegisterResponse:
    """Create a client or freelancer user account and issue a phone verification OTP."""
    settings = get_runtime_settings(request)
    response_body, _otp_code = await _auth_service.register_user(
        db_session,
        payload=payload,
        client_ip=_client_ip(request),
        rate_limiter=rate_limiter,
        settings=settings,
        sms_client=_sms_client(request),
    )
    return response_body


@router.post("/send-otp", response_model=AuthMessageResponse, status_code=status.HTTP_200_OK)
async def send_otp(
    payload: SendOtpRequest,
    request: Request,
    db_session: AsyncSession = Depends(get_db_session),
    rate_limiter: RateLimiter = Depends(get_rate_limiter),
) -> AuthMessageResponse:
    """Send a rate-limited 6-digit OTP for verification, login, or password recovery."""
    settings = get_runtime_settings(request)
    await _auth_service.send_otp(
        db_session,
        identifier=payload.identifier,
        channel=payload.channel,
        purpose=payload.purpose,
        client_ip=_client_ip(request),
        rate_limiter=rate_limiter,
        settings=settings,
        sms_client=_sms_client(request),
        email_client=_email_client(request),
    )
    return AuthMessageResponse(
        message="If the destination is eligible, a 6-digit verification code has been dispatched."
    )


@router.post("/verify-otp", response_model=AuthMessageResponse, status_code=status.HTTP_200_OK)
async def verify_otp(
    payload: VerifyOtpRequest,
    request: Request,
    db_session: AsyncSession = Depends(get_db_session),
) -> AuthMessageResponse:
    """Verify a single-use 6-digit OTP and activate pending accounts."""
    settings = get_runtime_settings(request)
    await _auth_service.verify_otp(
        db_session,
        identifier=payload.identifier,
        purpose=payload.purpose,
        code=payload.code,
        settings=settings,
    )
    return AuthMessageResponse(message="Verification completed successfully.")


@router.post("/login", response_model=TokenResponse, status_code=status.HTTP_200_OK)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db_session: AsyncSession = Depends(get_db_session),
    rate_limiter: RateLimiter = Depends(get_rate_limiter),
) -> TokenResponse:
    """Authenticate user credentials, set HttpOnly refresh & CSRF cookies, return RS256 token."""
    settings = get_runtime_settings(request)
    user, _db_session, access_token, raw_refresh, summary = await _auth_service.login(
        db_session,
        identifier=payload.identifier,
        password=payload.password,
        client_ip=_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
        rate_limiter=rate_limiter,
        settings=settings,
        expected_account_type=payload.expected_account_type,
        expected_worker_specialization=payload.expected_worker_specialization,
    )
    csrf_token = generate_csrf_token()
    set_auth_cookies(
        response,
        refresh_token=raw_refresh,
        csrf_token=csrf_token,
        role=user.account_type,
        settings=settings,
    )
    return TokenResponse(
        access_token=access_token,
        expires_in_seconds=settings.access_token_expire_minutes * 60,
        csrf_token=csrf_token,
        mfa_required=(user.account_type == "admin" and user.mfa_enabled),
        user=summary,
    )


@router.post("/firebase", response_model=TokenResponse, status_code=status.HTTP_200_OK)
async def firebase_exchange(
    payload: FirebaseAuthRequest,
    request: Request,
    response: Response,
    db_session: AsyncSession = Depends(get_db_session),
    rate_limiter: RateLimiter = Depends(get_rate_limiter),
) -> TokenResponse:
    """Verify Firebase Email/Google/GitHub ID token, apply RBAC, and issue VORKSY session."""
    settings = get_runtime_settings(request)
    user, _db_session, access_token, raw_refresh, summary = (
        await _auth_service.authenticate_with_firebase(
            db_session,
            id_token=payload.id_token,
            mode=payload.mode,
            expected_account_type=payload.expected_account_type,
            expected_worker_specialization=payload.expected_worker_specialization,
            full_name=payload.full_name,
            phone=payload.phone,
            accepted_terms=payload.accepted_terms,
            client_ip=_client_ip(request),
            user_agent=request.headers.get("User-Agent"),
            rate_limiter=rate_limiter,
            settings=settings,
            firebase_verifier=_firebase_verifier(request),
        )
    )
    csrf_token = generate_csrf_token()
    set_auth_cookies(
        response,
        refresh_token=raw_refresh,
        csrf_token=csrf_token,
        role=user.account_type,
        settings=settings,
    )
    return TokenResponse(
        access_token=access_token,
        expires_in_seconds=settings.access_token_expire_minutes * 60,
        csrf_token=csrf_token,
        mfa_required=(user.account_type == "admin" and user.mfa_enabled),
        user=summary,
    )


@router.post("/refresh", response_model=TokenResponse, status_code=status.HTTP_200_OK)
async def refresh_tokens(
    request: Request,
    response: Response,
    db_session: AsyncSession = Depends(get_db_session),
) -> TokenResponse:
    """Validate CSRF & HttpOnly refresh cookie, rotate session, and return access token."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)

    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    if not raw_refresh:
        raise UnauthorizedError("Missing refresh session cookie.", code="MISSING_REFRESH_COOKIE")

    try:
        user, _new_sess, access_token, new_raw_refresh, summary = (
            await _auth_service.refresh_session(
                db_session,
                raw_refresh_token=raw_refresh,
                client_ip=_client_ip(request),
                user_agent=request.headers.get("User-Agent"),
                settings=settings,
            )
        )
    except UnauthorizedError:
        clear_auth_cookies(response, settings)
        raise

    csrf_token = generate_csrf_token()
    set_auth_cookies(
        response,
        refresh_token=new_raw_refresh,
        csrf_token=csrf_token,
        role=user.account_type,
        settings=settings,
    )
    is_admin_mfa_pending = (
        user.account_type == "admin" and user.mfa_enabled and not summary.mfa_verified
    )
    return TokenResponse(
        access_token=access_token,
        expires_in_seconds=settings.access_token_expire_minutes * 60,
        csrf_token=csrf_token,
        mfa_required=is_admin_mfa_pending,
        user=summary,
    )


@router.post("/logout", response_model=AuthMessageResponse, status_code=status.HTTP_200_OK)
async def logout(
    request: Request,
    response: Response,
    db_session: AsyncSession = Depends(get_db_session),
) -> AuthMessageResponse:
    """Validate CSRF and revoke the current cookie-bound session."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)

    raw_refresh = request.cookies.get(REFRESH_COOKIE_NAME)
    if raw_refresh:
        await _session_service.revoke_by_refresh_token(
            db_session,
            raw_refresh_token=raw_refresh,
            reason="logout",
        )
    clear_auth_cookies(response, settings)
    return AuthMessageResponse(message="Signed out successfully.")


@router.post("/logout-all", response_model=AuthMessageResponse, status_code=status.HTTP_200_OK)
async def logout_all(
    request: Request,
    response: Response,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> AuthMessageResponse:
    """Revoke every active session for the authenticated user."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)

    await _session_service.revoke_all_user_sessions(
        db_session,
        user_id=principal.user.id,
        reason="logout_all",
    )
    clear_auth_cookies(response, settings)
    return AuthMessageResponse(message="All active sessions have been signed out.")


@router.post("/forgot-password", response_model=AuthMessageResponse, status_code=status.HTTP_200_OK)
async def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db_session: AsyncSession = Depends(get_db_session),
    rate_limiter: RateLimiter = Depends(get_rate_limiter),
) -> AuthMessageResponse:
    """Initiate password recovery without disclosing whether an account exists."""
    settings = get_runtime_settings(request)
    await _auth_service.forgot_password(
        db_session,
        identifier=payload.identifier,
        client_ip=_client_ip(request),
        rate_limiter=rate_limiter,
        settings=settings,
        sms_client=_sms_client(request),
        email_client=_email_client(request),
    )
    return AuthMessageResponse(
        message="If an account matches that identifier, recovery instructions have been sent."
    )


@router.post("/reset-password", response_model=AuthMessageResponse, status_code=status.HTTP_200_OK)
async def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    db_session: AsyncSession = Depends(get_db_session),
) -> AuthMessageResponse:
    """Reset password after verifying recovery OTP and enforcing password history."""
    settings = get_runtime_settings(request)
    await _auth_service.reset_password(
        db_session,
        identifier=payload.identifier,
        code=payload.code,
        new_password=payload.new_password,
        confirm_password=payload.confirm_password,
        client_ip=_client_ip(request),
        settings=settings,
        email_client=_email_client(request),
    )
    return AuthMessageResponse(message="Password updated successfully. Please sign in again.")


@router.get("/me", response_model=UserSummary, status_code=status.HTTP_200_OK)
async def get_me(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> UserSummary:
    """Return the authenticated user's profile, roles, and permissions."""
    mfa_verified = (
        principal.session.mfa_verified_at is not None
        if (principal.user.account_type == "admin" and principal.user.mfa_enabled)
        else True
    )
    return await _auth_service.build_user_summary(
        db_session,
        principal.user,
        mfa_verified=mfa_verified,
    )


@router.get(
    "/sessions",
    response_model=list[SessionSummaryResponse],
    status_code=status.HTTP_200_OK,
)
async def list_sessions(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[SessionSummaryResponse]:
    """List active sessions for the current user."""
    rows = await _session_service.list_active_sessions(db_session, user_id=principal.user.id)
    return [
        SessionSummaryResponse(
            id=row.id,
            ip_address=str(row.ip_address) if row.ip_address else None,
            user_agent=row.user_agent,
            created_at=row.created_at,
            expires_at=row.expires_at,
            is_current=row.id == principal.session.id,
        )
        for row in rows
    ]


@router.delete(
    "/sessions/{session_id}",
    response_model=AuthMessageResponse,
    status_code=status.HTTP_200_OK,
)
async def revoke_session(
    session_id: uuid.UUID,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> AuthMessageResponse:
    """Revoke a specific session belonging to the authenticated user."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    await _session_service.revoke_session_by_id(
        db_session,
        user_id=principal.user.id,
        session_id=session_id,
    )
    return AuthMessageResponse(message="Session revoked successfully.")


@router.post(
    "/admin/mfa/setup",
    response_model=AdminMfaSetupResponse,
    status_code=status.HTTP_200_OK,
)
async def admin_mfa_setup(
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_admin_user),
    db_session: AsyncSession = Depends(get_db_session),
) -> AdminMfaSetupResponse:
    """Begin TOTP MFA enrollment for an administrator."""
    settings = get_runtime_settings(request)
    return await _auth_service.setup_admin_mfa(
        db_session,
        admin_user=principal.user,
        settings=settings,
    )


@router.post(
    "/admin/mfa/verify",
    response_model=AdminMfaEnableResponse,
    status_code=status.HTTP_200_OK,
)
async def admin_mfa_verify(
    payload: AdminMfaVerifyRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_admin_user),
    db_session: AsyncSession = Depends(get_db_session),
) -> AdminMfaEnableResponse:
    """Verify initial TOTP code to activate MFA and generate recovery codes."""
    settings = get_runtime_settings(request)
    return await _auth_service.activate_admin_mfa(
        db_session,
        admin_user=principal.user,
        admin_session=principal.session,
        code=payload.code,
        client_ip=_client_ip(request),
        settings=settings,
    )


@router.post(
    "/admin/mfa/challenge",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
)
async def admin_mfa_challenge(
    payload: AdminMfaChallengeRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_admin_user),
    db_session: AsyncSession = Depends(get_db_session),
) -> TokenResponse:
    """Verify TOTP challenge during admin login or 5-minute step-up verification."""
    settings = get_runtime_settings(request)
    access_token, summary = await _auth_service.verify_admin_mfa_challenge(
        db_session,
        admin_user=principal.user,
        admin_session=principal.session,
        code=payload.code,
        client_ip=_client_ip(request),
        settings=settings,
    )
    csrf_token = request.cookies.get("vorksy_csrf_token") or generate_csrf_token()
    return TokenResponse(
        access_token=access_token,
        expires_in_seconds=settings.access_token_expire_minutes * 60,
        csrf_token=csrf_token,
        mfa_required=False,
        user=summary,
    )


@router.post(
    "/admin/mfa/recovery",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
)
async def admin_mfa_recovery(
    payload: AdminMfaRecoveryRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_admin_user),
    db_session: AsyncSession = Depends(get_db_session),
) -> TokenResponse:
    """Verify a single-use recovery code to complete admin MFA login."""
    settings = get_runtime_settings(request)
    access_token, summary = await _auth_service.verify_admin_recovery_code(
        db_session,
        admin_user=principal.user,
        admin_session=principal.session,
        recovery_code=payload.recovery_code,
        client_ip=_client_ip(request),
        settings=settings,
    )
    csrf_token = request.cookies.get("vorksy_csrf_token") or generate_csrf_token()
    return TokenResponse(
        access_token=access_token,
        expires_in_seconds=settings.access_token_expire_minutes * 60,
        csrf_token=csrf_token,
        mfa_required=False,
        user=summary,
    )
