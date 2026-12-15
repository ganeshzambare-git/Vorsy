"""Centralized application settings backed by environment variables."""

from functools import lru_cache
from typing import Literal
from urllib.parse import urlparse

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed runtime configuration for VORKSY backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "VORKSY API"
    app_version: str = "0.1.0"
    environment: Literal["development", "testing", "staging", "production"] = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"
    log_level: str = "INFO"

    # Database (runtime role: vorksy_app_rw)
    database_url: str = Field(
        default="postgresql+asyncpg://vorksy_app_rw:dev_password_change_me@localhost:5432/vorksy_db",
        description="Runtime async database URL using least-privilege application role.",
    )
    migration_database_url: str | None = Field(
        default=None,
        description="Optional migration async/sync URL using vorksy_migrator (Alembic only).",
    )
    test_database_url: str | None = Field(
        default=None,
        description="Isolated test database URL using runtime role vorksy_app_rw.",
    )
    test_migration_database_url: str | None = Field(
        default=None,
        description="Isolated test database migration URL using vorksy_migrator.",
    )
    db_pool_size: int = Field(default=10, ge=1, le=100)
    db_max_overflow: int = Field(default=20, ge=0, le=100)
    db_pool_timeout_seconds: int = Field(default=10, ge=1, le=60)
    db_pool_recycle_seconds: int = Field(default=1800, ge=60)
    db_command_timeout_seconds: int = Field(default=15, ge=1, le=120)
    db_echo: bool = False

    # Redis
    redis_url: str = "redis://localhost:6379/0"
    redis_required: bool = True
    redis_socket_timeout_seconds: float = 2.0

    # Security & JWT
    secret_key: str = Field(
        default="dev-only-insecure-placeholder-change-before-staging",
        min_length=32,
    )
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = Field(default=15, ge=1, le=120)
    refresh_token_expire_days: int = Field(default=7, ge=1, le=90)

    # Network & CORS
    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:3000"])
    allowed_hosts: list[str] = Field(default_factory=lambda: ["localhost", "127.0.0.1"])

    @field_validator("secret_key")
    @classmethod
    def validate_secret_key(cls, value: str, info: object) -> str:
        """Reject placeholder secret keys outside development/testing."""
        data = getattr(info, "data", {})
        env = data.get("environment", "development")
        if env in {"staging", "production"} and "change" in value.lower():
            raise ValueError("SECRET_KEY must be replaced with a cryptographically random secret.")
        return value

    @property
    def is_development(self) -> bool:
        """Return True when running in local development mode."""
        return self.environment == "development"

    @property
    def is_testing(self) -> bool:
        """Return True when running automated tests."""
        return self.environment == "testing"

    @property
    def is_local_database(self) -> bool:
        """Determine whether the configured database host is local."""
        parsed = urlparse(self.database_url.replace("+asyncpg", ""))
        return parsed.hostname in {"localhost", "127.0.0.1", "postgres", "::1", None}

    @property
    def openapi_url(self) -> str | None:
        """Expose OpenAPI schema only in development and testing."""
        if self.environment in {"development", "testing"}:
            return f"{self.api_v1_prefix}/openapi.json"
        return None

    @property
    def docs_url(self) -> str | None:
        """Expose Swagger UI only in development and testing."""
        if self.environment in {"development", "testing"}:
            return f"{self.api_v1_prefix}/docs"
        return None

    @property
    def redoc_url(self) -> str | None:
        """Expose ReDoc only in development and testing."""
        if self.environment in {"development", "testing"}:
            return f"{self.api_v1_prefix}/redoc"
        return None


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
