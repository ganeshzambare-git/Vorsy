"""Strict Pydantic request and response schemas for authentication, sessions, and MFA."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

WorkerSpecialization = Literal["electrical", "media_production", "it_solutions"]
ROLE_DISPLAY_LABELS: dict[str, str] = {
    "client": "Customer / General User",
    "freelancer": "Worker / Freelancer",
    "admin": "Administrator",
}


def normalize_account_type_alias(value: str) -> str:
    """Map UX aliases ('customer', 'worker') onto canonical DB roles ('client', 'freelancer')."""
    normalized = value.strip().lower()
    if normalized == "customer":
        return "client"
    if normalized == "worker":
        return "freelancer"
    return normalized


class StrictRequestModel(BaseModel):
    """Base model forbidding unexpected fields on sensitive API boundaries."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class RegisterRequest(StrictRequestModel):
    """Account registration payload (customer/client or worker/freelancer only)."""

    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    phone: str = Field(min_length=10, max_length=20)
    password: str = Field(min_length=12, max_length=128)
    confirm_password: str = Field(min_length=12, max_length=128)
    account_type: Literal["client", "freelancer", "customer", "worker"]
    worker_specialization: WorkerSpecialization | None = None
    accepted_terms: bool

    @field_validator("account_type", mode="before")
    @classmethod
    def normalize_role(cls, value: str) -> str:
        """Accept customer/worker aliases and map to canonical client/freelancer roles."""
        if not isinstance(value, str):
            raise ValueError("Invalid account type.")
        mapped = normalize_account_type_alias(value)
        if mapped not in {"client", "freelancer"}:
            raise ValueError(
                "Public registration only supports customer/client or worker/freelancer."
            )
        return mapped

    @field_validator("accepted_terms")
    @classmethod
    def must_accept_terms(cls, value: bool) -> bool:
        """Require explicit acceptance of terms and privacy policy."""
        if not value:
            raise ValueError("You must accept the terms of service and privacy policy.")
        return value

    @model_validator(mode="after")
    def validate_specialization_by_role(self) -> "RegisterRequest":
        """Enforce mandatory specialization for workers and prohibit it for customers."""
        if self.account_type == "freelancer" and self.worker_specialization is None:
            raise ValueError(
                "Workers/freelancers must select one specialization "
                "(electrical, media_production, or it_solutions)."
            )
        if self.account_type == "client" and self.worker_specialization is not None:
            raise ValueError("Customer accounts cannot carry a worker specialization.")
        return self


class SendOtpRequest(StrictRequestModel):
    """Request issuance of a 6-digit OTP."""

    identifier: str = Field(min_length=3, max_length=255)
    channel: Literal["sms", "email", "whatsapp"] = "sms"
    purpose: Literal["phone_verify", "email_verify", "login_2fa", "password_reset"]


class VerifyOtpRequest(StrictRequestModel):
    """Verify a 6-digit single-use OTP."""

    identifier: str = Field(min_length=3, max_length=255)
    purpose: Literal["phone_verify", "email_verify", "login_2fa", "password_reset"]
    code: str = Field(pattern=r"^\d{6}$")


class LoginRequest(StrictRequestModel):
    """Password login supporting email/phone and optional portal role + specialization checks."""

    identifier: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)
    expected_account_type: Literal["client", "freelancer", "customer", "worker", "admin"] | None = (
        None
    )
    expected_worker_specialization: WorkerSpecialization | None = None

    @field_validator("expected_account_type", mode="before")
    @classmethod
    def normalize_expected_role(cls, value: str | None) -> str | None:
        if value is None:
            return None
        mapped = normalize_account_type_alias(str(value))
        if mapped not in {"client", "freelancer", "admin"}:
            raise ValueError("Invalid expected account type.")
        return mapped


class ForgotPasswordRequest(StrictRequestModel):
    """Start password recovery without revealing whether an account exists."""

    identifier: str = Field(min_length=3, max_length=255)


class ResetPasswordRequest(StrictRequestModel):
    """Complete password reset using verified OTP."""

    identifier: str = Field(min_length=3, max_length=255)
    code: str = Field(pattern=r"^\d{6}$")
    new_password: str = Field(min_length=12, max_length=128)
    confirm_password: str = Field(min_length=12, max_length=128)


class AdminMfaVerifyRequest(StrictRequestModel):
    """Activate admin TOTP MFA after setup."""

    code: str = Field(pattern=r"^\d{6}$")


class AdminMfaChallengeRequest(StrictRequestModel):
    """Verify 6-digit TOTP code for login completion or 5-minute step-up."""

    code: str = Field(pattern=r"^\d{6}$")


class AdminMfaRecoveryRequest(StrictRequestModel):
    """Verify a single-use admin recovery code."""

    recovery_code: str = Field(min_length=8, max_length=24)


class AssignAdminRoleRequest(StrictRequestModel):
    """Assign one of the five administrative roles to a user."""

    user_id: uuid.UUID
    role_code: Literal[
        "super_admin",
        "project_reviewer",
        "user_manager",
        "finance_manager",
        "support_manager",
    ]


class AdminUpdateSpecializationRequest(StrictRequestModel):
    """Admin-only authorization request to change a worker's locked specialization."""

    worker_specialization: WorkerSpecialization
    reason: str = Field(min_length=5, max_length=500)


class FirebaseAuthRequest(StrictRequestModel):
    """Firebase Email/Google/GitHub ID-token exchange request."""

    id_token: str = Field(min_length=20, max_length=8192)
    mode: Literal["login", "register"] = "login"
    expected_account_type: Literal["client", "freelancer", "customer", "worker", "admin"] | None = (
        None
    )
    expected_worker_specialization: WorkerSpecialization | None = None
    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    phone: str | None = Field(default=None, min_length=10, max_length=20)
    accepted_terms: bool = False

    @field_validator("expected_account_type", mode="before")
    @classmethod
    def normalize_expected_role(cls, value: str | None) -> str | None:
        """Normalize customer/worker aliases for Firebase login/onboarding."""
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("Invalid expected account type.")
        mapped = normalize_account_type_alias(value)
        if mapped not in {"client", "freelancer", "admin"}:
            raise ValueError("Invalid expected account type.")
        return mapped


class AuthMessageResponse(BaseModel):
    """Standard non-sensitive authentication status response."""

    message: str


class RegisterResponse(BaseModel):
    """Registration result excluding sensitive credentials or OTP values."""

    user_id: uuid.UUID
    account_type: Literal["client", "freelancer"]
    role_label: str = "Customer / General User"
    worker_specialization: WorkerSpecialization | None = None
    status: str
    verification_channel: str
    message: str


class UserSummary(BaseModel):
    """Safe user projection returned in auth responses and /me."""

    id: uuid.UUID
    email: EmailStr
    phone_e164: str | None
    full_name: str
    account_type: str
    role_label: str = "Customer / General User"
    worker_specialization: str | None = None
    status: str
    mfa_enabled: bool
    mfa_verified: bool = False
    admin_roles: list[str] = Field(default_factory=list)
    permissions: list[str] = Field(default_factory=list)


class TokenResponse(BaseModel):
    """Access-token payload paired with HttpOnly refresh and CSRF cookies."""

    access_token: str
    token_type: Literal["bearer"] = Field(default="bearer")
    expires_in_seconds: int
    csrf_token: str
    mfa_required: bool = False
    user: UserSummary


class SessionSummaryResponse(BaseModel):
    """Active user session projection."""

    id: uuid.UUID
    ip_address: str | None
    user_agent: str | None
    created_at: datetime
    expires_at: datetime
    is_current: bool


class AdminMfaSetupResponse(BaseModel):
    """TOTP provisioning details for initial admin MFA enrollment."""

    provisioning_uri: str
    manual_entry_secret: str
    issuer: str


class AdminMfaEnableResponse(BaseModel):
    """Confirmation and one-time recovery codes shown when MFA is activated."""

    mfa_enabled: bool
    recovery_codes: list[str]
    message: str
