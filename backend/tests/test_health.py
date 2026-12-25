"""Tests for health probes, security headers, configuration, and error handling."""

from unittest.mock import AsyncMock, patch

import pytest
from app.core.config import Settings
from app.core.jwt import create_access_token, decode_access_token, generate_rsa_keypair
from app.core.security import hash_password, verify_password
from app.main import create_app
from httpx import ASGITransport, AsyncClient


@pytest.mark.asyncio
async def test_liveness_probe_returns_alive(client: AsyncClient) -> None:
    response = await client.get("/health/live")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "alive"
    assert payload["service"] == "VORKSY API"
    assert "checks" not in payload
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["X-Request-ID"]


@pytest.mark.asyncio
async def test_v1_liveness_probe_works(client: AsyncClient) -> None:
    response = await client.get("/api/v1/health/live")
    assert response.status_code == 200
    assert response.json()["status"] == "alive"


@pytest.mark.asyncio
async def test_readiness_probe_succeeds_when_dependencies_healthy(client: AsyncClient) -> None:
    client._transport.app.state.redis_client.ping = AsyncMock(return_value=True)
    with patch("app.api.v1.health.check_database_health", return_value=(True, "ok")):
        response = await client.get("/health/ready")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ready"
    assert payload["checks"]["database"]["status"] == "ok"
    assert payload["checks"]["redis"]["status"] == "ok"


@pytest.mark.asyncio
async def test_readiness_probe_returns_503_when_database_unavailable(client: AsyncClient) -> None:
    client._transport.app.state.redis_client.ping = AsyncMock(return_value=True)
    with patch(
        "app.api.v1.health.check_database_health",
        return_value=(False, "unavailable: ConnectionRefusedError"),
    ):
        response = await client.get("/api/v1/health/ready")

    assert response.status_code == 503
    payload = response.json()
    assert payload["status"] == "not_ready"
    assert payload["checks"]["database"]["status"] == "unavailable"
    assert payload["checks"]["redis"]["status"] == "ok"


@pytest.mark.asyncio
async def test_readiness_probe_returns_503_when_redis_unavailable(client: AsyncClient) -> None:
    client._transport.app.state.redis_client.ping = AsyncMock(side_effect=ConnectionError("down"))
    with patch("app.api.v1.health.check_database_health", return_value=(True, "ok")):
        response = await client.get("/health/ready")

    assert response.status_code == 503
    payload = response.json()
    assert payload["status"] == "not_ready"
    assert payload["checks"]["redis"]["status"] == "unavailable"


@pytest.mark.asyncio
async def test_openapi_disabled_in_production() -> None:
    prod_settings = Settings(
        environment="production",
        secret_key="prod-random-secret-key-over-thirty-two-characters-long",
    )
    prod_app = create_app(custom_settings=prod_settings)
    assert prod_app.openapi_url is None
    assert prod_app.docs_url is None

    transport = ASGITransport(app=prod_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        response = await ac.get("/api/v1/openapi.json")
    assert response.status_code == 404


def test_password_hashing_and_jwt_round_trip() -> None:
    hashed = hash_password("StrongPass!2026")
    assert hashed != "StrongPass!2026"
    assert verify_password("StrongPass!2026", hashed) is True
    assert verify_password("WrongPass", hashed) is False

    priv_pem, pub_pem = generate_rsa_keypair()
    jwt_settings = Settings(
        environment="testing",
        jwt_private_key_pem=priv_pem,
        jwt_public_key_pem=pub_pem,
    )
    token = create_access_token(
        user_id="user-123",
        role="client",
        session_id="sess-456",
        settings=jwt_settings,
    )
    claims = decode_access_token(token, jwt_settings)
    assert claims["sub"] == "user-123"
    assert claims["role"] == "client"
    assert claims["type"] == "access"
