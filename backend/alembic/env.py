"""Alembic async migration environment using the dedicated migration role."""

import asyncio
from logging.config import fileConfig

import app.models  # noqa: F401  -- ensure all 35 models register on Base.metadata
from alembic import context
from app.core.config import get_settings
from app.db.base import Base
from app.db.session import prepare_asyncpg_url_and_connect_args
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _resolve_migration_url() -> tuple[str, dict[str, object]]:
    settings = get_settings()
    x_args = context.get_x_argument(as_dictionary=True)
    target = x_args.get("target", "default")
    default_url = (
        settings.test_migration_database_url
        if target == "testing"
        else settings.migration_database_url
    )
    raw_url = config.get_main_option("sqlalchemy.url") or default_url
    if not raw_url:
        raise RuntimeError(
            "MIGRATION_DATABASE_URL must be configured for Alembic migrations. "
            "Do not run migrations with the runtime application role."
        )
    return prepare_asyncpg_url_and_connect_args(
        raw_url,
        is_local="localhost" in raw_url or "127.0.0.1" in raw_url,
        command_timeout_seconds=settings.db_command_timeout_seconds,
    )


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    clean_url, _ = _resolve_migration_url()
    context.configure(
        url=clean_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
        compare_server_default=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    """Execute migrations within a synchronous connection callback."""
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        compare_type=True,
        compare_server_default=True,
    )

    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    """Create async migration engine and run migrations."""
    clean_url, connect_args = _resolve_migration_url()
    configuration = config.get_section(config.config_ini_section, {})
    configuration["sqlalchemy.url"] = clean_url

    connectable = async_engine_from_config(
        configuration,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        connect_args=connect_args,
    )

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode."""
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
