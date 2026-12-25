"""Centralized append-only audit logging with JSONB diff calculation and redaction."""

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.rbac_audit import AuditLog

_SENSITIVE_FRAGMENTS = ("password", "token", "otp", "secret", "recovery", "auth_key")


def _serialize_value(value: Any) -> Any:
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, list):
        return [_serialize_value(item) for item in value]
    if isinstance(value, dict):
        return _redact_dict(value)
    return value


def _redact_dict(data: dict[str, Any]) -> dict[str, Any]:
    cleaned: dict[str, Any] = {}
    for key, val in data.items():
        lowered = key.lower()
        if any(frag in lowered for frag in _SENSITIVE_FRAGMENTS):
            cleaned[key] = "[REDACTED]"
        else:
            cleaned[key] = _serialize_value(val)
    return cleaned


def compute_jsonb_diff(
    before_obj: dict[str, Any],
    after_obj: dict[str, Any],
    tracked_fields: tuple[str, ...] | frozenset[str],
) -> tuple[dict[str, Any], dict[str, Any], list[str]]:
    """Compute minimal JSONB before/after snapshots plus sorted changed field names."""
    before_diff: dict[str, Any] = {}
    after_diff: dict[str, Any] = {}
    changed_fields: list[str] = []

    for field in sorted(tracked_fields):
        old_val = _serialize_value(before_obj.get(field))
        new_val = _serialize_value(after_obj.get(field))
        if old_val != new_val:
            changed_fields.append(field)
            before_diff[field] = old_val
            after_diff[field] = new_val

    return before_diff, after_diff, changed_fields


async def record_audit_log(
    session: AsyncSession,
    *,
    actor_user_id: uuid.UUID | None,
    actor_role: str,
    action: str,
    entity_type: str,
    entity_id: uuid.UUID | None,
    request_id: str | None = None,
    ip_address: str | None = None,
    before_state: dict[str, Any] | None = None,
    after_state: dict[str, Any] | None = None,
    changed_fields: list[str] | None = None,
    reason: str | None = None,
) -> None:
    """Append an immutable audit row without RETURNING to preserve admin-only SELECT RLS."""
    sanitized_before = _redact_dict(before_state) if before_state is not None else None
    sanitized_after = _redact_dict(after_state) if after_state is not None else None
    if changed_fields is not None:
        sanitized_after = dict(sanitized_after or {})
        sanitized_after["changed_fields"] = list(changed_fields)

    await session.execute(
        insert(AuditLog).values(
            actor_user_id=actor_user_id,
            actor_role=actor_role,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            request_id=request_id,
            ip_address=ip_address,
            before_state=sanitized_before,
            after_state=sanitized_after,
            reason=reason,
        )
    )
