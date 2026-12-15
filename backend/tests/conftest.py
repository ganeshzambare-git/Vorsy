"""Shared pytest fixtures for backend unit and integration tests."""

from collections.abc import AsyncIterator
from unittest.mock import AsyncMock

import pytest
from app.core.config import Settings
from app.main import create_app
from httpx import ASGITransport, AsyncClient


@pytest.fixture
def test_settings() -> Settings:
    """Provide isolated testing configuration."""
    return Settings(
        environment="testing",
        debug=False,
        secret_key="test-only-secret-key-with-more-than-thirty-two-bytes",
        redis_required=True,
    )


@pytest.fixture
async def client(test_settings: Settings) -> AsyncIterator[AsyncClient]:
    """Yield an AsyncClient wired to the FastAPI app without external network calls."""
    app = create_app(custom_settings=test_settings)
    app.state.db_engine = AsyncMock()
    app.state.redis_client = AsyncMock()

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as async_client:
        yield async_client
