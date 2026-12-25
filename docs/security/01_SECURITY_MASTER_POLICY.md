# 01 — Security Master Policy

**Status:** `IMPLEMENTED` (Application & DB controls verified; live AWS/WAF provisioning `BLOCKED` pending cloud credentials)

## Purpose & Scope
Defines the baseline security architecture for **VORKSY** across FastAPI (`backend/app/`), Next.js (`frontend/`), PostgreSQL 16 (`vorksy_db`), Redis 7, Celery workers, and AWS (`ap-south-1`) / Vercel targets.

## Non-Negotiable Security Invariants
1. **Least-Privilege Runtime Database Role:** Application traffic uses `vorksy_app_rw` (`NOBYPASSRLS`, zero owned tables); schema DDL runs exclusively under `vorksy_migrator`.
2. **Row-Level Security & Tenant Isolation:** All private and financial tables enforce transaction-scoped RLS (`app.current_user_id`, `app.current_user_role`).
3. **Immutability of Audit & Financial Ledgers:** `audit_logs`, `transactions_ledger`, `contact_access_logs`, `security_events`, and `password_history` reject runtime `UPDATE` and `DELETE` via PostgreSQL triggers.
4. **Fail-Closed Critical Boundaries:** File malware scans (`scan_status = 'failed'`), missing webhook HMAC signatures (`401`), missing `Idempotency-Key` headers (`422`), and production rate-limiter outages (`503`) fail closed.
5. **No Secret Commits & Zero PII Token Leakage:** Zero credentials committed to Git; OTPs, passwords, refresh tokens, and PII are excluded from JWT claims and structured logs.
