"""Liveness and readiness probe endpoints."""

from fastapi import APIRouter, Request, Response, status
from redis.asyncio import Redis

from app.core.config import Settings, get_settings
from app.db.session import check_database_health
from app.schemas.health import DependencyCheck, LivenessResponse, ReadinessResponse

router = APIRouter(tags=["health"])


async def _check_redis(redis_client: Redis | None, settings: Settings) -> tuple[bool, str]:
    if not settings.redis_required:
        return True, "disabled"
    if redis_client is None:
        return False, "unavailable: client_not_initialized"
    try:
        pong = await redis_client.ping()
        return (True, "ok") if pong else (False, "unavailable: empty_ping")
    except Exception as exc:
        return False, f"unavailable: {type(exc).__name__}"


@router.get(
    "/health/live",
    response_model=LivenessResponse,
    status_code=status.HTTP_200_OK,
    summary="Process liveness check",
)
async def liveness_check(request: Request) -> LivenessResponse:
    """Confirm the API process is running without probing external dependencies."""
    settings: Settings = getattr(request.app.state, "settings", get_settings())
    return LivenessResponse(
        status="alive",
        service=settings.app_name,
        version=settings.app_version,
    )


@router.get(
    "/health/ready",
    response_model=ReadinessResponse,
    summary="Dependency readiness check",
)
async def readiness_check(request: Request, response: Response) -> ReadinessResponse:
    """Verify PostgreSQL and required Redis dependencies before serving traffic."""
    settings: Settings = getattr(request.app.state, "settings", get_settings())
    db_engine = request.app.state.db_engine
    redis_client: Redis | None = getattr(request.app.state, "redis_client", None)

    db_ok, db_detail = await check_database_health(db_engine)
    redis_ok, redis_detail = await _check_redis(redis_client, settings)

    checks = {
        "database": DependencyCheck(
            status="ok" if db_ok else "unavailable",
            detail=None if db_ok else db_detail,
        ),
        "redis": DependencyCheck(
            status=(
                "disabled"
                if not settings.redis_required
                else ("ok" if redis_ok else "unavailable")
            ),
            detail=None if (redis_ok or not settings.redis_required) else redis_detail,
        ),
    }

    is_ready = db_ok and redis_ok
    if not is_ready:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return ReadinessResponse(
        status="ready" if is_ready else "not_ready",
        service=settings.app_name,
        version=settings.app_version,
        checks=checks,
    )
