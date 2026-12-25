# VORKSY System Architecture

## 1. Frontend (`frontend/`)
- **Framework:** Next.js `16.5.1` (App Router), React `19.1.0`, TypeScript `5.8.3` (`strict: true`), Tailwind CSS `3.4.17`, shadcn/ui (Radix primitives), React Hook Form `7.56.4`, Zod `4.6.7`, Zustand `5.0.5`, Vitest `4.1.12`.
- **Middleware (`frontend/middleware.ts`):** Generates unique 128-bit CSP nonce per request, enforces strict security headers (`X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS in HTTPS), validates redirects (`sanitizeRedirectPath`), and strictly isolates `/client/*` (`client`), `/freelancer/*` (`freelancer`), and `/admin/*` (`admin`, bypassing `/admin/login`) using role hint cookies (`vorksy_session`, `vorksy_role`), while Server Component layouts verify cookies server-side and backend enforces real RBAC/JWT auth.
- **API & State Layer:** Purely in-memory Zustand session state (`stores/use-auth-store.ts`) + single-flight 401 refresh lock & CSRF `X-CSRF-Token` injector (`lib/apiclient.ts`).

## 2. Backend (`backend/`)
- **Framework:** FastAPI `0.168.1`, Python `3.13.14` (`uv` package manager), SQLAlchemy `2.0.59` async ORM, Alembic `1.20.1`, Pydantic `2.14.4`, `asyncpg 0.32.0`, `structlog`.
- **API Prefix (`/api/v1`):**
  - `health.py`: `/health/live`, `/health/ready`
  - `auth.py`: 12 core auth endpoints + `POST /auth/firebase` (Email/Google/GitHub ID token verification & VORKSY session minting) + 4 `/admin/mfa/*` endpoints
  - `categories.py`: `GET /categories`
  - `admin_rbac.py`: Role assignment (requires `platform:configure` + 5m step-up) & scoped role-check endpoints
  - `clients.py` & `freelancers.py`: Profile, privacy, skills, and portfolio endpoints
  - `projects.py`: Public discovery (`GET /projects`, `GET /projects/public/{id_or_ref}`), Draft creation (`VRK-YYYY-NNNNN`), `GET /my`, 8-step wizard saves, update (BR-001), submission, and status
  - `applications.py`: `/freelancers/projects/{id}/apply`, `/freelancers/applications`, `/freelancers/applications/{id}/contact` (BR-004), `/clients/projects/{id}/applications`, `/clients/applications/{id}/shortlist|accept|reject`
  - `execution.py`: `/milestones/{id}/submit|approve|request-changes`, `/clients/projects/{id}/execution`, `/freelancers/assignments[/{id}]`
  - `finance.py` & `admin_finance.py`: `/payments/orders|verify|my|{id}/status` (`require_customer_or_finance_admin` with masked fees for customers), `/payments/webhooks/{provider}` + `/webhooks/razorpay`, `/payouts/my`, `/ledger/my`, `/refunds`, `/disputes*`, `/contracts/{id}/reviews`, `/admin/finance/summary`, `/admin/payments` + `/admin/payments/export`, `/admin/ledger`, `/admin/payouts/{id}/settle`, `/admin/refunds`, `/admin/disputes*`, `/admin/reviews/{id}/moderate`
  - `notifications.py`: `/notifications`, `/{id}/read`, `/read-all`
  - `uploads.py`: `/uploads/presign`, `/complete`, `/status`, `/download`, `DELETE` (private `quarantine/` -> `clean/`/`rejected/`)
  - `admin_projects.py`: `/admin/projects/overview|pending|audit-logs`, `/{id}`, `/approve`, `/request-changes`, `/reject`, `/history` (`projects:moderate` RBAC)
- **Core Security & Services (`app/core/`, `app/services/`):** `security.py`, `jwt.py`, `rate_limit.py`, `mfa.py`, `csrf.py`, `auth_service.py`, `session_service.py`, `otp_service.py`, `seed_service.py`, `audit_service.py`, `notification_service.py`, `state_machines.py`, `profile_service.py`, `project_service.py`, `project_discovery_svc.py`, `application_svc.py`, `contact_reveal_svc.py`, `execution_svc.py`, `ledger_service.py`, `payment_service.py`, `refund_payout_service.py`, `dispute_service.py`, `review_service.py`, `storage_service.py`, `moderation_service.py`.

## 3. Database (`PostgreSQL 16.16` on Neon)
- **35 Tables** across `identity.py`, `profiles.py`, `marketplace.py`, `contracts.py`, `finance.py`, `rbac_audit.py`, and `privacy_notifications.py` (head `0011`).
- **Extensions:** `pgcrypto 1.3`, `pg_trgm 1.6` (GIN trigram indexes on project titles, headlines, skills).
- **Security:** `vorksy_migrator` owns tables/DDL; `vorksy_app_rw` (`NOBYPASSRLS`) executes runtime DML scoped by PostgreSQL RLS (`app.current_user_id`, `app.current_user_role`, `app.current_worker_specialization`, reset on every SQLAlchemy `begin` event), `fn_specialization_matches_category(TEXT, UUID)`, admin-only financial table SELECT policies, `SECURITY DEFINER` cross-party read helpers (`fn_user_display_name`, `fn_is_project_worker_or_applicant`, `fn_authorized_client_contact`), contract column-immutability triggers (`trg_contracts_terms_immutable`), and append-only triggers (`audit_logs`, `transactions_ledger`, `contact_access_logs`, `security_events`, `password_history`).

## 4. Integrations & Workers
- **Messaging & Payment Adapters (`app/integrations/`):** `Msg91Client` (DLT Flow SMS OTP), `SesClient` (Amazon SES verification/reset/security alert emails), `RazorpayClient` (Orders, Refunds, Route Payouts & HMAC-SHA256 Checkout/Webhook verification with derived local sandbox fallback).
- **Infrastructure (`docker-compose.yml`, `render.yaml`, `infra/terraform/`, `frontend/vercel.json`, `app/workers/`):** PostgreSQL 16, Redis 7, Mailpit, ClamAV 1.4 (`security` profile), Celery upload scanning pipeline, Render FastAPI blueprint (`render.yaml`), AWS `ap-south-1` KMS/S3/CloudWatch Terraform, and Vercel BOM1/SIN1 config.
