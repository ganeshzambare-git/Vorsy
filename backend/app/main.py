"""FastAPI application factory and lifespan configuration."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from redis.asyncio import Redis

from app.api.v1.health import router as health_router
from app.api.v1.router import v1_router
from app.core.config import Settings, get_settings
from app.core.logging import configure_logging, get_logger
from app.db.session import create_engine_from_settings
from app.exceptions import register_exception_handlers
from app.middleware.request_context import RequestContextMiddleware


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Manage startup and graceful shutdown of database and Redis resources."""
    settings: Settings = app.state.settings
    logger = get_logger(__name__)

    db_engine = create_engine_from_settings(settings)
    redis_client: Redis = Redis.from_url(
        settings.redis_url,
        socket_connect_timeout=settings.redis_socket_timeout_seconds,
        socket_timeout=settings.redis_socket_timeout_seconds,
        decode_responses=True,
    )
    if settings.is_development and not settings.redis_required:
        try:
            await redis_client.ping()
        except Exception:
            await redis_client.aclose()
            try:
                import fakeredis.aioredis

                redis_client = fakeredis.aioredis.FakeRedis(decode_responses=True)
                logger.info("redis_dev_fakeredis_fallback")
            except ImportError:
                pass

    app.state.db_engine = db_engine
    app.state.redis_client = redis_client

    logger.info(
        "application_startup",
        environment=settings.environment,
        version=settings.app_version,
    )
    try:
        yield
    finally:
        await redis_client.aclose()
        await db_engine.dispose()
        logger.info("application_shutdown")


def create_app(custom_settings: Settings | None = None) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = custom_settings or get_settings()
    configure_logging(
        log_level=settings.log_level,
        json_logs=not settings.is_development,
    )

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        openapi_url=settings.openapi_url,
        docs_url=settings.docs_url,
        redoc_url=settings.redoc_url,
        lifespan=lifespan,
    )
    application.state.settings = settings

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "Idempotency-Key",
            "X-Request-ID",
            "X-CSRF-Token",
        ],
    )
    application.add_middleware(RequestContextMiddleware)

    register_exception_handlers(application)

    # Root health probes for load balancers / container orchestrators
    application.include_router(health_router)
    # Versioned API routes
    application.include_router(v1_router, prefix=settings.api_v1_prefix)

    return application


app = create_app()
