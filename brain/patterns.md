# VORKSY Approved Implementation Patterns

## 1. Authentication, Cookies & CSRF Pattern
- Access token (`15m`, `RS256`, `kid` header, `sid` session claim, `mfa` flag) is returned in JSON and held strictly **in memory** inside `useAuthStore` (`frontend/stores/use-auth-store.ts`).
- Refresh token (`256-bit` random secret, SHA-256 hashed in `user_sessions`) travels in `Secure`, `HttpOnly`, `SameSite=Lax` cookie `vorksy_refresh_token` scoped to `/api/v1/auth`.
- Cookie-authenticated & mutating requests require `Origin` allowlist verification plus double-submit CSRF matching between `vorksy_csrf_token` cookie and `X-CSRF-Token` header (`app/core/csrf.py`).
- Frontend concurrent `401` responses share one single-flight `inFlightRefresh` promise inside `frontend/lib/apiclient.ts`.

## 2. Database Access, RLS & Immutable Audit Pattern
- `backend/app/db/session.py` resets `app.current_user_id = ''`, `app.current_user_role = 'anonymous'`, and `app.current_worker_specialization = ''` via `SET LOCAL` on every `begin` event so pooled connections never leak tenant/role state across requests.
- Every authenticated service method calls `set_actor_rls(session, user_id=..., role=...)` to set transaction-scoped `app.current_user_id` and `app.current_user_role` (with `get_current_principal` also binding `app.current_worker_specialization`).
- System-internal cross-table financial lookups executed during non-admin workflows (such as `RefundPayoutService.queue_payout_for_milestone` inside client `approve_milestone`) must temporarily elevate to `payment_webhook` inside `try ... finally` and restore `actor_role`, never exposing financial data to the caller.
- Always `await session.flush()` and `await session.refresh(obj)` **before** `await session.commit()`, because `SET LOCAL` resets at transaction commit.
- Never instantiate ORM `AuditLog` or cross-party `Notification` with `session.add(...)` from non-admin routes (SQLAlchemy emits `INSERT ... RETURNING`, failing RLS `SELECT` isolation). Always call `audit_service.record_audit_log(...)` or `notification_service.record_notification(...)` (`insert(...).values(...)` with optional `idempotency_key` `ON CONFLICT DO NOTHING`); inside `payment_webhook` context, temporarily switch `set_actor_rls(..., role="admin")` when emitting audit/notification records for `payment.payer_user_id` before restoring `payment_webhook`.
- Never query `users` directly for another party's name/contact under RLS (`users_isolation_select`). Use `fn_user_display_name(UUID)` for names and `fn_authorized_client_contact(cp_id, project_id)` via `resolve_visible_client_contact(...)` for BR-004 privacy-gated contact reveal.
- Never allow RLS policies on `projects` and child tables (`assignments`, `applications`) to reference each other directly without a `SECURITY DEFINER` SQL helper (`fn_is_project_worker_or_applicant`) to prevent infinite RLS policy recursion.

## 3. Concurrency, State Machine & BR-001 Pattern
- Lock mutable project rows with `.with_for_update()` and verify optional `expected_version` -> `409 VERSION_CONFLICT`.
- All project status mutations go strictly through `state_machines.transition_project_state(...)`, validating against the 14-entry `PROJECT_TRANSITION_MATRIX` and recording atomic audit logs.
- Edits to `PUBLISHED` projects run `detect_material_changes(...)`; material changes automatically transition `PUBLISHED -> UNDER_REVIEW` inside the same DB transaction.

## 4. Input Sanitization & Safe Error Responses
- Use `ConfigDict(extra="forbid", str_strip_whitespace=True)` on write schemas.
- Sanitize permitted rich text via `nh3.clean(...)` and validate URLs with `urlparse` (`http`/`https` only).
- `handlers.py` converts Pydantic v2 `RequestValidationError` entries into JSON-safe dicts (`loc`, `msg`, `type`) so validator `ValueError` instances never cause `TypeError` serialization errors.

## 5. Next.js 16 / React 19 UI Pattern
- Wrap `useSearchParams()` consumers in `<React.Suspense>`.
- Use `useWatch({ control, name })` from `react-hook-form` instead of `watch()`, never call `setState` synchronously inside `useEffect`, and isolate components using `useRouter()` away from unmocked shared render helpers (e.g. `<SignOutButton />` mounted only for non-public roles).
