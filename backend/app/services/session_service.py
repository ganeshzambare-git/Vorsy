"""Atomic refresh-token rotation, replay detection, and session management service."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any, cast

from sqlalchemy import select, text, update
from sqlalchemy.engine import CursorResult
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.jwt import generate_refresh_token, hash_refresh_token
from app.core.logging import get_logger
from app.exceptions import NotFoundError, UnauthorizedError
from app.models.identity import SecurityEvent, User, UserSession

logger = get_logger(__name__)


async def _set_auth_system_rls_context(session: AsyncSession) -> None:
    await session.execute(text("SET LOCAL app.current_user_role = 'auth_system'"))


class SessionService:
    """Manages user refresh-token sessions, atomic rotation, and replay protection."""

    async def create_session(
        self,
        session: AsyncSession,
        *,
        user_id: uuid.UUID,
        ip_address: str | None,
        user_agent: str | None,
        settings: Settings,
        token_family_id: uuid.UUID | None = None,
        mfa_verified_at: datetime | None = None,
        step_up_verified_at: datetime | None = None,
    ) -> tuple[UserSession, str]:
        """Create a new refresh session storing only the SHA-256 hash of the token."""
        await _set_auth_system_rls_context(session)
        raw_token = generate_refresh_token()
        token_hash = hash_refresh_token(raw_token)
        now = datetime.now(UTC)

        db_session = UserSession(
            user_id=user_id,
            token_family_id=token_family_id or uuid.uuid4(),
            refresh_token_hash=token_hash,
            ip_address=ip_address,
            user_agent=user_agent[:512] if user_agent else None,
            expires_at=now + timedelta(days=settings.refresh_token_expire_days),
            mfa_verified_at=mfa_verified_at,
            step_up_verified_at=step_up_verified_at,
        )
        session.add(db_session)
        await session.flush()
        return db_session, raw_token

    async def rotate_refresh_token(
        self,
        session: AsyncSession,
        *,
        raw_refresh_token: str,
        ip_address: str | None,
        user_agent: str | None,
        settings: Settings,
    ) -> tuple[User, UserSession, str]:
        """Atomically rotate a refresh token; revoke entire family on replay detection."""
        await _set_auth_system_rls_context(session)
        token_hash = hash_refresh_token(raw_refresh_token)
        now = datetime.now(UTC)

        # Row-level lock ensures two concurrent refresh calls serialize on the same token row.
        stmt = (
            select(UserSession)
            .where(UserSession.refresh_token_hash == token_hash)
            .with_for_update()
        )
        existing = (await session.execute(stmt)).scalar_one_or_none()
        if existing is None:
            raise UnauthorizedError("Invalid refresh session.", code="INVALID_REFRESH_TOKEN")

        if existing.revoked_at is not None:
            # Replay detected: revoke the entire token family immediately and persist telemetry.
            await session.execute(
                update(UserSession)
                .where(
                    UserSession.token_family_id == existing.token_family_id,
                    UserSession.revoked_at.is_(None),
                )
                .values(revoked_at=now, revocation_reason="replay_detected")
            )
            session.add(
                SecurityEvent(
                    user_id=existing.user_id,
                    event_type="token_reuse_detected",
                    ip_address=ip_address,
                    user_agent=user_agent[:512] if user_agent else None,
                    metadata_json={
                        "token_family_id": str(existing.token_family_id),
                        "session_id": str(existing.id),
                    },
                )
            )
            await session.commit()
            logger.warning(
                "refresh_token_replay_detected",
                user_id=str(existing.user_id),
                token_family_id=str(existing.token_family_id),
            )
            raise UnauthorizedError(
                "Refresh token reuse detected; session family revoked.",
                code="TOKEN_REUSE_DETECTED",
            )

        if existing.expires_at <= now:
            existing.revoked_at = now
            existing.revocation_reason = "expired"
            await session.commit()
            raise UnauthorizedError("Refresh token expired.", code="REFRESH_TOKEN_EXPIRED")

        user = (
            await session.execute(select(User).where(User.id == existing.user_id))
        ).scalar_one_or_none()
        if (
            user is None
            or user.deleted_at is not None
            or user.status in {"suspended", "locked", "deactivated"}
        ):
            existing.revoked_at = now
            existing.revocation_reason = "account_inactive"
            await session.commit()
            raise UnauthorizedError("Account is not active.", code="ACCOUNT_INACTIVE")

        existing.revoked_at = now
        existing.revocation_reason = "rotated"

        new_session, new_raw_token = await self.create_session(
            session,
            user_id=existing.user_id,
            ip_address=ip_address,
            user_agent=user_agent,
            settings=settings,
            token_family_id=existing.token_family_id,
            mfa_verified_at=existing.mfa_verified_at,
            step_up_verified_at=existing.step_up_verified_at,
        )
        await session.commit()
        return user, new_session, new_raw_token

    async def revoke_by_refresh_token(
        self,
        session: AsyncSession,
        *,
        raw_refresh_token: str,
        reason: str = "logout",
    ) -> uuid.UUID | None:
        """Revoke the session matching a raw refresh token."""
        await _set_auth_system_rls_context(session)
        token_hash = hash_refresh_token(raw_refresh_token)
        existing = (
            await session.execute(
                select(UserSession).where(UserSession.refresh_token_hash == token_hash)
            )
        ).scalar_one_or_none()
        if existing is None:
            return None
        if existing.revoked_at is None:
            existing.revoked_at = datetime.now(UTC)
            existing.revocation_reason = reason
            await session.commit()
        return existing.user_id

    async def revoke_all_user_sessions(
        self,
        session: AsyncSession,
        *,
        user_id: uuid.UUID,
        reason: str = "logout_all",
    ) -> int:
        """Revoke all active sessions belonging to a user."""
        await _set_auth_system_rls_context(session)
        now = datetime.now(UTC)
        result = await session.execute(
            update(UserSession)
            .where(UserSession.user_id == user_id, UserSession.revoked_at.is_(None))
            .values(revoked_at=now, revocation_reason=reason)
        )
        await session.commit()
        cursor = cast(CursorResult[Any], result)
        return int(cursor.rowcount or 0)

    async def list_active_sessions(
        self,
        session: AsyncSession,
        *,
        user_id: uuid.UUID,
    ) -> list[UserSession]:
        """List non-revoked, non-expired sessions for the authenticated user."""
        await _set_auth_system_rls_context(session)
        now = datetime.now(UTC)
        rows = (
            await session.execute(
                select(UserSession)
                .where(
                    UserSession.user_id == user_id,
                    UserSession.revoked_at.is_(None),
                    UserSession.expires_at > now,
                )
                .order_by(UserSession.created_at.desc())
            )
        ).scalars().all()
        return list(rows)

    async def revoke_session_by_id(
        self,
        session: AsyncSession,
        *,
        user_id: uuid.UUID,
        session_id: uuid.UUID,
    ) -> None:
        """Revoke a specific session owned by the user."""
        await _set_auth_system_rls_context(session)
        target = (
            await session.execute(
                select(UserSession).where(
                    UserSession.id == session_id,
                    UserSession.user_id == user_id,
                )
            )
        ).scalar_one_or_none()
        if target is None:
            raise NotFoundError("Session not found.", code="SESSION_NOT_FOUND")
        if target.revoked_at is None:
            target.revoked_at = datetime.now(UTC)
            target.revocation_reason = "revoked_by_user"
            await session.commit()
