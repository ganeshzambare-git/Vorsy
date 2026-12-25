# VORKSY Known Mistakes & Resolutions Log

## M1: `INSERT ... RETURNING` Into `audit_logs` Violates `audit_logs_admin_select` RLS
- **Cause:** Calling `session.add(AuditLog(...))` in client/auth flows causes SQLAlchemy to append `RETURNING audit_logs.id` when `created_at` has `server_default`, which PostgreSQL RLS rejects unless `app.current_user_role = 'admin'`.
- **Fix:** Always use `audit_service.record_audit_log(...)` via `insert(AuditLog).values(...)` (never `.returning(...)` / ORM `session.add`).
- **Status:** Resolved.

## M2: `session.refresh(obj)` After `session.commit()` Fails Under Transaction-Scoped RLS
- **Cause:** `SET LOCAL app.current_user_id` resets on `commit()`. Calling `session.refresh(project)` post-commit starts a fresh transaction with blank RLS context, causing `InvalidRequestError` on draft projects.
- **Fix:** `flush()` and `refresh()` inside the active transaction **before** `commit()`, and invoke `set_actor_rls(...)` prior to any post-commit read helpers (`build_project_response`).
- **Status:** Resolved.

## M3: Deleting Rows in Immutable `security_events` / `audit_logs` Test Cleanup Fails
- **Cause:** Append-only triggers (`trg_security_events_immutable`, `trg_audit_logs_immutable`) block `UPDATE` and `DELETE` even for `vorksy_migrator`.
- **Fix:** Integration test teardowns soft-deactivate `users` (`status = 'deactivated', deleted_at = now()`) after cleaning mutable child tables rather than deleting immutable log/user rows.
- **Status:** Resolved.

## M4: Pydantic v2 `ValueError` in `RequestValidationError.errors()` Broke `JSONResponse`
- **Cause:** Custom `@field_validator` `ValueError` objects remain inside `err["ctx"]["error"]`, raising `TypeError: Object of type ValueError is not JSON serializable`.
- **Fix:** Sanitized `exc.errors()` in [handlers.py](file:///d:/Vorksy/backend/app/exceptions/handlers.py) to `{"loc": ..., "msg": ..., "type": ...}` strings.
- **Status:** Resolved.

## M5: Alembic `op.drop_constraint(..., type_="check")` Doubles Constraint Prefix
- **Cause:** Passing `"ck_projects_status_valid"` when `NAMING_CONVENTION` defines `"ck": "ck_%(table_name)s_%(constraint_name)s"` causes Alembic to look up `ck_projects_ck_projects_status_valid`.
- **Fix:** Pass unprefixed `"status_valid"` / `"scan_status_valid"` to `op.drop_constraint`, and keep custom PostgreSQL constraint identifiers `<= 63` characters.
- **Status:** Resolved.

## M6: Next.js 16 / React 19 ESLint & `httpx` Shared Cookie Pitfalls
- **Problems:** (a) `react-hooks/incompatible-library` on `watch()`; (b) `@next/next/no-location-assign-relative-destination` on `window.location.assign`; (c) un-Suspense'd `useSearchParams()` failing `next build`; (d) multiple test logins on one `httpx.AsyncClient` overwriting `vorksy_csrf_token` cookies.
- **Fixes:** Use `useWatch()`, `<SignOutButton />` with `useRouter()`, `<React.Suspense>` wrappers, and `client.cookies.clear()` + explicit `Cookie` header per test actor.
- **Status:** Resolved.

## M7: `security_events` Enum & Published `document_attachments` RLS Visibility
- **Causes:** (a) `security_events.event_type` enforces an auth-specific CHECK constraint (`ck_security_events_event_type_valid`) rejecting custom upload event types; (b) `document_attachments_access_policy` permits public/counterparty `SELECT` only when `is_public = true AND scan_status = 'clean' AND deleted_at IS NULL`.
- **Fixes:** Record upload malware detections (`upload.infected_rejected`) in `audit_logs` rather than `security_events`; keep `is_public = false` on presign/draft, set `is_public = true` only when `moderation_service.approve_project` publishes `PUBLISHED`, and reset `is_public = false` on `request_changes`, `reject_project`, or BR-001 reversion.
- **Status:** Resolved.

## M8: Cross-Party RLS Reads (`users` / `in_progress` `projects`) & Immutable `contracts` Cleanup
- **Causes:** (a) `users_isolation_select` hides counterparty `users` rows (blocking display names and BR-004 phone lookup under `vorksy_app_rw`); (b) `projects_select_policy` originally only permitted `status='open'` non-owner reads, hiding `in_progress` projects once hired workers joined `Project`; (c) referencing `assignments` directly inside `projects_select_policy` while `assignments_party_policy` references `projects` causes circular RLS recursion; (d) `trg_contracts_terms_immutable` rejects test-teardown `DELETE FROM contracts` even for `vorksy_migrator`.
- **Fixes:** Added `SECURITY DEFINER` SQL helpers (`fn_user_display_name`, `fn_is_project_worker_or_applicant`, `fn_authorized_client_contact`) + non-recursive `projects_select_policy` in Migration `0005`; split `notifications` RLS (`notifications_workflow_insert` + `record_notification` without `RETURNING`); and assert `{403, 404}` for RLS-isolated cross-user endpoints while keeping test cleanup soft-deactivated (`M3`).
- **Status:** Resolved.

## M9: PostgreSQL `ON CONFLICT DO NOTHING` Under Cross-User RLS & Webhook Audit Contexts
- **Causes:** (a) Using `INSERT INTO notifications ... ON CONFLICT DO NOTHING` for idempotent cross-user notifications invokes PostgreSQL's `SELECT` RLS policy (`notifications_owner_select`) during conflict arbitration, throwing `InsufficientPrivilegeError` when inserting for a counterparty; (b) emitting `audit_logs` inside `payment_webhook` context fails `audit_logs_append_insert` unless `SET LOCAL app.current_user_role = 'admin'`, and checking duplicate `transactions_ledger` rows requires `admin` SELECT visibility.
- **Fixes:** In `record_notification(...)`, wrap `insert(Notification).values(...)` with `idempotency_key` inside a `SAVEPOINT` (`async with session.begin_nested():`) catching `IntegrityError` instead of `ON CONFLICT DO NOTHING`; in `payment_service.py` / `ledger_service.py`, temporarily switch `payment_webhook` -> `admin` only for the audit/existence check and restore `payment_webhook` immediately in `finally`.
- **Status:** Resolved.

## M10: Admin-Only `payments` RLS Silently Blocking Client `approve_milestone` Payout Queuing
- **Cause:** After Migration `0009` locked `payments` and `payouts` SELECT policies to `admin`/`payment_webhook`, calling `RefundPayoutService.queue_payout_for_milestone` inside client `approve_milestone` ran `SELECT ... FROM payments` under `role='client'`, returning zero rows and skipping payout queuing.
- **Fix:** Wrapped the internal `Payment`/`Payout`/TDS lookup inside `queue_payout_for_milestone` with `set_actor_rls(..., role="payment_webhook")` in `try ... finally` (always restoring `actor_role`), keeping financial records hidden from non-admin callers while preserving escrow payout automation.
- **Status:** Resolved.
