"""Health check response schemas."""

from typing import Literal

from pydantic import BaseModel


class LivenessResponse(BaseModel):
    """Response model for process liveness probes."""

    status: Literal["alive"]
    service: str
    version: str


class DependencyCheck(BaseModel):
    """Status of an individual downstream dependency."""

    status: Literal["ok", "unavailable", "disabled"]
    detail: str | None = None


class ReadinessResponse(BaseModel):
    """Response model for dependency-aware readiness probes."""

    status: Literal["ready", "not_ready"]
    service: str
    version: str
    checks: dict[str, DependencyCheck]
