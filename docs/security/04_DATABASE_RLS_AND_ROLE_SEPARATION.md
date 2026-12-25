# 04 — Database RLS and Role Separation

**Status:** `IMPLEMENTED` (Verified on PostgreSQL 16 Neon `testing` and `main` via `vorksy_app_rw`)

## Role Separation (`backend/alembic/versions/0002_security_indexes_rls.py`)
- **`vorksy_migrator`:** Owns schema objects and executes approved Alembic migrations (`0001`–`0007`). Never configured as the runtime API connection role.
- **`vorksy_app_rw`:** `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOBYPASSRLS`, owns `0` tables, and receives explicit `SELECT/INSERT/UPDATE/DELETE` privileges where business rules permit.

## Transaction-Scoped RLS (`backend/app/services/profile_service.py`)
- Every database session transaction sets `SET LOCAL app.current_user_id` and `SET LOCAL app.current_user_role` via `set_actor_rls(...)`.
- Because `SET LOCAL` automatically clears upon `COMMIT`/`ROLLBACK`, pooled connections never leak prior-request identities across requests.
- Non-recursive `SECURITY DEFINER` helpers (`fn_user_display_name`, `fn_is_project_worker_or_applicant`, `fn_authorized_client_contact`) allow authorized cross-party reads without disabling RLS (`test_database_security.py`).
