"""Async SQLAlchemy engine, session lifecycle, and dependency health checks."""

import ssl
from collections.abc import AsyncIterator
from typing import Any
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

from sqlalchemy import event, text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import Settings, get_settings


def prepare_asyncpg_url_and_connect_args(
    database_url: str,
    *,
    is_local: bool,
    command_timeout_seconds: int,
) -> tuple[str, dict[str, Any]]:
    """Normalize PostgreSQL URL query params for asyncpg and enforce SSL when non-local."""
    parsed = urlparse(database_url)
    query = parse_qs(parsed.query)

    sslmode = query.pop("sslmode", [None])[0]
    query.pop("channel_binding", None)

    clean_query = urlencode(query, doseq=True)
    clean_url = urlunparse(parsed._replace(query=clean_query))

    connect_args: dict[str, Any] = {"command_timeout": command_timeout_seconds}
    if sslmode in {"require", "verify-ca", "verify-full"} or not is_local:
        connect_args["ssl"] = ssl.create_default_context()

    return clean_url, connect_args


def create_engine_from_settings(settings: Settings) -> AsyncEngine:
    """Build the runtime AsyncEngine using least-privilege application credentials."""
    clean_url, connect_args = prepare_asyncpg_url_and_connect_args(
        settings.database_url,
        is_local=settings.is_local_database,
        command_timeout_seconds=settings.db_command_timeout_seconds,
    )
    async_engine = create_async_engine(
        clean_url,
        echo=settings.db_echo,
        pool_pre_ping=True,
        pool_size=settings.db_pool_size,
        max_overflow=settings.db_max_overflow,
        pool_timeout=settings.db_pool_timeout_seconds,
        pool_recycle=settings.db_pool_recycle_seconds,
        connect_args=connect_args,
    )

    @event.listens_for(async_engine.sync_engine, "begin")
    def _reset_rls_gucs_on_begin(conn: Any) -> None:
        if conn.dialect.name == "postgresql":
            conn.exec_driver_sql("SET LOCAL app.current_user_id = ''")
            conn.exec_driver_sql("SET LOCAL app.current_user_role = 'anonymous'")
            conn.exec_driver_sql("SET LOCAL app.current_worker_specialization = ''")

    return async_engine


_settings = get_settings()
engine: AsyncEngine = create_engine_from_settings(_settings)
AsyncSessionFactory: async_sessionmaker[AsyncSession] = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def get_db_session() -> AsyncIterator[AsyncSession]:
    """FastAPI dependency yielding an async database session."""
    async with AsyncSessionFactory() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise


async def check_database_health(db_engine: AsyncEngine) -> tuple[bool, str]:
    """Execute a lightweight query to verify PostgreSQL connectivity."""
    try:
        async with db_engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return True, "ok"
    except Exception as exc:
        return False, f"unavailable: {type(exc).__name__}"
