"""Idempotent database seed runner for RBAC roles, permissions, and service categories."""

import asyncio

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import get_settings
from app.db.session import create_engine_from_settings
from app.services.seed_service import seed_initial_categories, seed_rbac_roles_and_permissions


async def run_seed(*, use_testing_db: bool = False) -> None:
    """Seed RBAC roles/permissions and initial service categories idempotently."""
    settings = get_settings()
    target_url = settings.test_database_url if use_testing_db else settings.database_url
    if not target_url:
        raise RuntimeError("Target database URL is not configured.")
    scoped_settings = settings.model_copy(update={"database_url": target_url})
    engine = create_engine_from_settings(scoped_settings)
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)

    try:
        async with factory() as session:
            await seed_rbac_roles_and_permissions(session)
            await seed_initial_categories(session)
            await session.commit()
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(run_seed())
