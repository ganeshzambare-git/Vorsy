"""Authentication, admin MFA, 5-minute step-up, and 5-role RBAC FastAPI dependencies."""

import uuid
from collections.abc import Callable, Coroutine
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from redis.asyncio import Redis
from sqlalchemy import or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.jwt import decode_access_token
from app.core.mfa import is_step_up_valid
from app.core.rate_limit import RateLimiter
from app.db.session import get_db_session
from app.exceptions import ForbiddenError, UnauthorizedError
from app.models.identity import User, UserSession
from app.models.profiles import FreelancerProfile
from app.models.rbac_audit import (
    AdminPermission,
    AdminRole,
    AdminRolePermission,
    UserAdminRole,
)

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedPrincipal:
    """Resolved authenticated user, active DB session, roles, specialization, and permissions."""

    user: User
    session: UserSession
    admin_roles: tuple[str, ...]
    permissions: frozenset[str]
    worker_specialization: str | None = None


def get_runtime_settings(request: Request) -> Settings:
    """Resolve Settings bound to the FastAPI app state."""
    return getattr(request.app.state, "settings", get_settings())


def get_rate_limiter(request: Request) -> RateLimiter:
    """Provide Redis-backed sliding-window rate limiter."""
    settings = get_runtime_settings(request)
    redis_client: Redis | None = getattr(request.app.state, "redis_client", None)
    return RateLimiter(redis_client, settings)


async def load_user_rbac(
    session: AsyncSession,
    user_id: uuid.UUID,
) -> tuple[tuple[str, ...], frozenset[str]]:
    """Load active admin role codes and permissions for a user."""
    now = datetime.now(UTC)
    stmt = (
        select(AdminRole.code, AdminPermission.code)
        .join(UserAdminRole, UserAdminRole.role_id == AdminRole.id)
        .outerjoin(AdminRolePermission, AdminRolePermission.role_id == AdminRole.id)
        .outerjoin(AdminPermission, AdminPermission.id == AdminRolePermission.permission_id)
        .where(
            UserAdminRole.user_id == user_id,
            UserAdminRole.revoked_at.is_(None),
            or_(UserAdminRole.expires_at.is_(None), UserAdminRole.expires_at > now),
        )
    )
    rows = (await session.execute(stmt)).all()
    roles = tuple(sorted({str(r[0]) for r in rows if r[0]}))
    perms = frozenset(str(r[1]) for r in rows if r[1])
    return roles, perms


async def get_current_principal(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db_session: AsyncSession = Depends(get_db_session),
) -> AuthenticatedPrincipal:
    """Authenticate an RS256 Bearer access token against active DB user and session."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError("Missing bearer token.", code="MISSING_TOKEN")

    settings = get_runtime_settings(request)
    claims = decode_access_token(credentials.credentials, settings)

    try:
        user_id = uuid.UUID(str(claims["sub"]))
        session_id = uuid.UUID(str(claims["sid"]))
    except (KeyError, ValueError) as exc:
        raise UnauthorizedError("Malformed token claims.", code="INVALID_TOKEN_CLAIMS") from exc

    await db_session.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))

    user = (await db_session.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if user is None or user.deleted_at is not None or user.status in {
        "suspended",
        "locked",
        "deactivated",
    }:
        raise UnauthorizedError("Account is inactive.", code="ACCOUNT_INACTIVE")

    user_session = (
        await db_session.execute(
            select(UserSession).where(
                UserSession.id == session_id,
                UserSession.user_id == user_id,
            )
        )
    ).scalar_one_or_none()
    now = datetime.now(UTC)
    if (
        user_session is None
        or user_session.revoked_at is not None
        or user_session.expires_at <= now
    ):
        raise UnauthorizedError("Session is no longer active.", code="SESSION_REVOKED")

    token_role = str(claims.get("role") or "")
    if token_role != user.account_type:
        raise UnauthorizedError("Token role mismatch; sign in again.", code="ROLE_MISMATCH")

    roles, permissions = (
        await load_user_rbac(db_session, user.id)
        if user.account_type == "admin"
        else ((), frozenset())
    )
    worker_spec: str | None = None
    if user.account_type == "freelancer":
        worker_spec = (
            await db_session.execute(
                select(FreelancerProfile.worker_specialization).where(
                    FreelancerProfile.user_id == user.id
                )
            )
        ).scalar_one_or_none()
        token_spec = claims.get("spec")
        if token_spec and worker_spec and str(token_spec) != worker_spec:
            raise UnauthorizedError(
                "Worker specialization claim is stale; refresh your session.",
                code="SPECIALIZATION_STALE",
            )

    # Bind transaction-scoped multi-tenant & role/specialization RLS settings for downstream use.
    await db_session.execute(
        text("SELECT set_config('app.current_user_id', :uid, true)"),
        {"uid": str(user.id)},
    )
    await db_session.execute(
        text("SELECT set_config('app.current_user_role', :role, true)"),
        {"role": user.account_type},
    )
    await db_session.execute(
        text("SELECT set_config('app.current_worker_specialization', :spec, true)"),
        {"spec": worker_spec or ""},
    )

    return AuthenticatedPrincipal(
        user=user,
        session=user_session,
        admin_roles=roles,
        permissions=permissions,
        worker_specialization=worker_spec,
    )


async def get_optional_principal(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db_session: AsyncSession = Depends(get_db_session),
) -> AuthenticatedPrincipal | None:
    """Resolve authenticated principal when a Bearer header is supplied, else return None."""
    if credentials is None:
        return None
    return await get_current_principal(
        request=request,
        credentials=credentials,
        db_session=db_session,
    )


async def require_client_user(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
) -> AuthenticatedPrincipal:
    """Restrict access strictly to Customer / Client accounts."""
    if principal.user.account_type != "client":
        raise ForbiddenError(
            "Customer / client account access required.",
            code="CLIENT_ROLE_REQUIRED",
        )
    return principal


async def require_freelancer_user(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
) -> AuthenticatedPrincipal:
    """Restrict access strictly to Worker / Freelancer accounts with a bound specialization."""
    if principal.user.account_type != "freelancer":
        raise ForbiddenError(
            "Worker / freelancer account access required.",
            code="FREELANCER_ROLE_REQUIRED",
        )
    return principal


async def require_customer_or_finance_admin(
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
) -> AuthenticatedPrincipal:
    """Allow owning Customer accounts or MFA-verified Finance Admins; block Workers/other roles."""
    del request
    if principal.user.account_type == "client":
        return principal
    if principal.user.account_type == "admin":
        if not principal.user.mfa_enabled or principal.session.mfa_verified_at is None:
            raise ForbiddenError(
                "Admin MFA verification required for this session.",
                code="MFA_REQUIRED",
            )
        if "finance:manage" not in principal.permissions:
            raise ForbiddenError(
                "Missing required permission: finance:manage.",
                code="INSUFFICIENT_PERMISSION",
            )
        return principal
    raise ForbiddenError(
        "Customer or authorized Finance Admin access required.",
        code="CUSTOMER_OR_FINANCE_REQUIRED",
    )


async def require_admin_user(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
) -> AuthenticatedPrincipal:
    """Require an authenticated administrator account (before or during MFA enrollment)."""
    if principal.user.account_type != "admin":
        raise ForbiddenError("Administrator access required.", code="ADMIN_REQUIRED")
    return principal


async def require_admin_mfa(
    principal: AuthenticatedPrincipal = Depends(require_admin_user),
) -> AuthenticatedPrincipal:
    """Require MFA-enrolled and session-verified administrator access."""
    if not principal.user.mfa_enabled:
        raise ForbiddenError("Admin MFA must be enabled.", code="MFA_ENROLLMENT_REQUIRED")
    if principal.session.mfa_verified_at is None:
        raise ForbiddenError(
            "Admin MFA verification required for this session.",
            code="MFA_REQUIRED",
        )
    return principal


def require_permission(
    permission_code: str,
    *,
    require_step_up: bool = False,
) -> Callable[..., Coroutine[Any, Any, AuthenticatedPrincipal]]:
    """Dependency factory enforcing MFA-verified admin RBAC permissions and optional 5m step-up."""

    async def _dependency(
        request: Request,
        principal: AuthenticatedPrincipal = Depends(require_admin_mfa),
    ) -> AuthenticatedPrincipal:
        if permission_code not in principal.permissions:
            raise ForbiddenError(
                f"Missing required permission: {permission_code}.",
                code="INSUFFICIENT_PERMISSION",
            )
        if require_step_up:
            settings = get_runtime_settings(request)
            if not is_step_up_valid(
                principal.session.step_up_verified_at,
                window_seconds=settings.mfa_step_up_window_seconds,
            ):
                raise ForbiddenError(
                    "Recent MFA step-up verification required (5-minute window expired).",
                    code="STEP_UP_REQUIRED",
                )
        return principal

    return _dependency


def require_any_permission(
    *permission_codes: str,
    require_step_up: bool = False,
) -> Callable[..., Coroutine[Any, Any, AuthenticatedPrincipal]]:
    """Dependency factory allowing access if the admin holds any listed permission."""

    async def _dependency(
        request: Request,
        principal: AuthenticatedPrincipal = Depends(require_admin_mfa),
    ) -> AuthenticatedPrincipal:
        if not any(code in principal.permissions for code in permission_codes):
            raise ForbiddenError(
                "Insufficient administrative permissions.",
                code="INSUFFICIENT_PERMISSION",
            )
        if require_step_up:
            settings = get_runtime_settings(request)
            if not is_step_up_valid(
                principal.session.step_up_verified_at,
                window_seconds=settings.mfa_step_up_window_seconds,
            ):
                raise ForbiddenError(
                    "Recent MFA step-up verification required (5-minute window expired).",
                    code="STEP_UP_REQUIRED",
                )
        return principal

    return _dependency
