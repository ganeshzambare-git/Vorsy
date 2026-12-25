"""Centralized application settings backed by environment variables."""

import json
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

    # Firebase Authentication (Admin SDK verification for Email/Google/GitHub)
    firebase_project_id: str = ""
    firebase_credentials_path: str | None = None
    firebase_service_account_json: str | None = None

    # Security, RS256 JWT & Key Rotation
    secret_key: str = Field(
        default="dev-only-insecure-placeholder-change-before-staging",
        min_length=32,
    )
    jwt_algorithm: Literal["RS256"] = "RS256"
    jwt_issuer: str = "https://api.vorksy.in"
    jwt_audience: str = "vorksy-web"
    jwt_active_kid: str = "vorksy-rs256-v1"
    jwt_private_key_pem: str = ""
    jwt_public_key_pem: str = ""
    jwt_public_keys_json: str = "{}"
    access_token_expire_minutes: int = Field(default=15, ge=1, le=60)
    refresh_token_expire_days: int = Field(default=7, ge=1, le=90)

    # Argon2id & HIBP
    argon2_memory_cost_kib: int = Field(default=65536, ge=16384)
    argon2_time_cost: int = Field(default=3, ge=1)
    argon2_parallelism: int = Field(default=4, ge=1)
    password_history_depth: int = Field(default=5, ge=1, le=20)
    hibp_enabled: bool = True
    hibp_fail_open: bool = True
    hibp_timeout_seconds: float = 3.0

    # OTP & Rate Limiting
    otp_expire_seconds: int = Field(default=300, ge=60, le=900)
    otp_max_attempts: int = Field(default=5, ge=1, le=10)
    otp_resend_cooldown_seconds: int = Field(default=60, ge=15, le=300)
    otp_phone_limit_count: int = Field(default=3, ge=1)
    otp_phone_limit_window_seconds: int = Field(default=900, ge=60)
    login_ip_limit_count: int = Field(default=5, ge=1)
    login_ip_limit_window_seconds: int = Field(default=60, ge=10)

    # Admin MFA & Step-Up
    mfa_encryption_key: str = ""
    mfa_issuer_name: str = "VORKSY Admin"
    mfa_step_up_window_seconds: int = Field(default=300, ge=60, le=900)
    mfa_recovery_code_count: int = Field(default=10, ge=6, le=20)

    # Cookies & CSRF
    cookie_secure: bool | None = None
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    cookie_domain: str | None = None
    frontend_origin: str = "http://localhost:3000"

    # External Providers (MSG91 & Amazon SES)
    msg91_auth_key: str = ""
    msg91_sender_id: str = "VORKSY"
    msg91_dlt_template_id: str = ""
    msg91_base_url: str = "https://control.msg91.com/api/v5"
    msg91_timeout_seconds: float = 5.0

    aws_region: str = "ap-south-1"
    aws_access_key_id: str | None = None
    aws_secret_access_key: str | None = None
    aws_session_token: str | None = None
    ses_sender_email: str = "no-reply@vorksy.in"
    ses_configuration_set: str | None = None
    ses_timeout_seconds: float = 5.0

    # S3 Secure Uploads, Celery & ClamAV Malware Scanning
    s3_uploads_bucket: str = "vorksy-uploads"
    s3_endpoint_url: str | None = None
    s3_presign_put_expire_seconds: int = Field(default=300, ge=60, le=3600)
    s3_presign_get_expire_seconds: int = Field(default=60, ge=15, le=900)
    upload_max_image_bytes: int = Field(default=10 * 1024 * 1024, ge=1024)
    upload_max_pdf_bytes: int = Field(default=15 * 1024 * 1024, ge=1024)
    upload_max_image_dimension: int = Field(default=8192, ge=256, le=20000)

    celery_broker_url: str = "redis://localhost:6379/1"
    celery_result_backend: str = "redis://localhost:6379/2"
    celery_task_always_eager: bool = False

    clamav_host: str = "localhost"
    clamav_port: int = 3310
    clamav_timeout_seconds: float = 15.0

    # Razorpay Route, Cashfree Marketplace, Commission, Tax, Disputes & Blind Reviews (G5-G8)
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""
    razorpay_base_url: str = "https://api.razorpay.com/v1"
    razorpay_timeout_seconds: float = 10.0
    cashfree_app_id: str = ""
    cashfree_secret_key: str = ""
    cashfree_webhook_secret: str = ""
    cashfree_base_url: str = "https://sandbox.cashfree.com/pg"
    cashfree_api_version: str = "2023-08-01"
    cashfree_timeout_seconds: float = 10.0
    default_payment_provider: Literal["razorpay", "cashfree"] = "razorpay"
    fee_rules_schedule_json: str = "[]"
    platform_fee_bps: int = Field(default=1000, ge=0, le=5000)
    gst_on_fee_bps: int = Field(default=1800, ge=0, le=5000)
    tds_withholding_bps: int = Field(default=100, ge=0, le=2000)
    tds_annual_threshold_minor: int = Field(default=3_000_000, ge=0)
    dispute_evidence_window_days: int = Field(default=7, ge=1, le=60)
    review_blind_window_days: int = Field(default=14, ge=1, le=90)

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
    def effective_cookie_secure(self) -> bool:
        """Use Secure cookies automatically in staging/production unless explicitly overridden."""
        if self.cookie_secure is not None:
            return self.cookie_secure
        return self.environment in {"staging", "production"}

    def get_public_keys_by_kid(self) -> dict[str, str]:
        """Return mapping of JWT key ID (kid) -> RSA public key PEM for rotation."""
        keys: dict[str, str] = {}
        if self.jwt_public_keys_json:
            parsed = json.loads(self.jwt_public_keys_json)
            if isinstance(parsed, dict):
                keys.update({str(k): str(v).replace("\\n", "\n") for k, v in parsed.items()})
        if self.jwt_public_key_pem:
            keys[self.jwt_active_kid] = self.jwt_public_key_pem.replace("\\n", "\n")
        return keys

    def get_private_key_pem(self) -> str:
        """Return normalized active RSA private key PEM."""
        return self.jwt_private_key_pem.replace("\\n", "\n")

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
