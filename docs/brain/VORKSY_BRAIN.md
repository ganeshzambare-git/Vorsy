# VORKSY Engineering Brain File

> **Single Source of Truth Index** — Last updated: 2026-12-15 (Block 1.1 Sign-Off)

## 1. Verified Repository Architecture
- **Workspace:** `d:\Vorksy` (Git branch `main`)
- **Backend:** `backend/` (FastAPI `0.168.1`, SQLAlchemy `2.0.59`, Alembic `1.20.1`, Pydantic `2.14.4`, `asyncpg 0.32.0`, `uv` lockfile)
- **Frontend:** `frontend/` (Next.js `16.5.1`, React `19.1.0`, TypeScript `5.8.3` strict, Tailwind CSS `3.4.17`, shadcn/ui Radix primitives, Zustand `5.0.5`, React Hook Form `7.56.4`, Zod `4.6.7`, Vitest `4.1.12`)
- **DevSecOps:** `docker-compose.yml`, `.github/workflows/securityci.yml`
- **Docs:** [35_table_schema_proposal.md](file:///d:/Vorksy/docs/database/35_table_schema_proposal.md), [backup_and_recovery.md](file:///d:/Vorksy/docs/database/backup_and_recovery.md)

## 2. Approved & Verified Technology Versions
- Python `3.13.14` (`uv 0.11.21`, `backend/uv.lock` pinning 84 resolved packages)
- Node.js `v25.1.0`, `npm 11.6.2` (`frontend/package-lock.json`, 548 audited packages)
- PostgreSQL `16.16` (Neon project `Vorksy` / `purple-smoke-90502570`, region `aws-ap-southeast-1`, database `vorksy_db`, UTF-8, `pgcrypto 1.3`, `pg_trgm 1.6`)

## 3. Database Schema & Migration Status
- **Gate 1 Approved:** Complete 35-table schema approved and implemented across 7 domain modules (`backend/app/models/`).
- **Migrations Applied (`0002` head, 0 drift via `alembic check`):**
  - `0001_initial_schema.py`: All 35 tables, PKs, FKs, checks, unique constraints, partial unique indexes, and GIN trigram indexes (`pg_trgm`).
  - `0002_security_indexes_rls.py`: Least-privilege `vorksy_app_rw` grants, immutable append-only triggers (`audit_logs`, `transactions_ledger`, `contact_access_logs`, `security_events`, `password_history`), 23-table RLS policies, and 5 partial discovery/security indexes.
  - **Rollback Verified:** Executed `alembic -x target=testing downgrade 0001` -> `upgrade head` -> `alembic check` (`No new upgrade operations detected.`).
- **Role Separation Verified:**
  - `vorksy_migrator`: DB owner / DDL role (`MIGRATION_DATABASE_URL`, Alembic only).
  - `vorksy_app_rw`: Runtime DML role (`rolsuper=false`, `rolbypassrls=false`, `rolcreatedb=false`, `rolcreaterole=false`, owns 0 tables, verified `InsufficientPrivilegeError` on DDL, verified RLS user & project moderation isolation, and immutable protection on `audit_logs`, `transactions_ledger`, and `contact_access_logs`).

## 4. Frontend & Web Security Architecture
- **Design Tokens:** `#081E36` (primary dark), `#102A43` (secondary dark), `#00D2D3` (accent cyan), `#0F766E` (teal), `#F3F7F7` (background); fonts `Plus Jakarta Sans`, `Inter`, `JetBrains Mono`.
- **Middleware (`frontend/middleware.ts`):** Per-request 128-bit CSP nonce (`'nonce-...'` + `'strict-dynamic'`, no `unsafe-inline`/`unsafe-eval` in production `script-src`), HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, protected `/client/*`, `/freelancer/*`, `/admin/*`, and strict open-redirect sanitization (`sanitizeRedirectPath`). Server Component layouts independently verify auth/role cookies.
- **Note:** Next.js `16.5.1` logs a deprecation notice for `middleware.ts` in favor of `proxy.ts`; retained `middleware.ts` per Block 1.1 filename spec.

## 5. CI/CD & Known Blockers
- **CI Workflow:** `.github/workflows/securityci.yml` defines Ruff, Mypy, Bandit, `pip-audit`, Alembic + PostgreSQL 16 test verification, ESLint, `tsc --noEmit`, `npm audit`, Vitest, `next build`, Gitleaks, and Trivy. (Local GitHub Actions execution not run because repo is local-only without a GitHub remote yet.)
- **Host Docker / Redis / Mailpit Blocker:** `docker` and local `psql` are not installed on host `PATH`, so `docker-compose.yml` was authored but live local Docker containers (`postgres`, `redis`, `mailpit`, `clamav`) could not be started/probed on this machine. PostgreSQL 16 is live and verified via Neon; Redis readiness check is disabled (`REDIS_REQUIRED=false`) in local `.env` until Docker/Redis is available.

## 6. Acceptance Criteria Summary
- **PASS (36/41):** `REPO-01..04`, `API-01..03`, `DB-01..11`, `SEC-01..03`, `FE-01..05`, `WEBSEC-01..04`, `CI-01..02`, `CI-04..05`, `QA-01..04`.
- **BLOCKED / NOT TESTED (5/41):**
  - `INFRA-01` (**BLOCKED** — `docker` CLI not installed on host; `docker-compose.yml` syntax/container startup could not be executed locally).
  - `CI-03` / GitHub Actions remote workflow execution (**NOT TESTED** — Gitleaks/Trivy CI workflow authored in `.github/workflows/securityci.yml`; local non-gitignored file regex scan passed with 0 secret matches, while full Gitleaks/Trivy binaries and GitHub Actions runner are not present locally).
