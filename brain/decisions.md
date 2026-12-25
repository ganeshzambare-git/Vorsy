# VORKSY Engineering Decisions (ADR Log)

## ADR-01: Database & Role Separation
- **Decision:** PostgreSQL 16 (Neon cloud dev/test branches `main` & `testing`, `vorksy_db`) with strict separation between `vorksy_migrator` (DDL only) and `vorksy_app_rw` (`NOBYPASSRLS`, DML only).
- **Reason:** Prevents runtime SQL injection or app bugs from altering schemas or bypassing RLS.

## ADR-02: Preserve 35-Table Schema Across Extensions
- **Decision:** Extend `users`, `user_sessions`, `client_profiles`, `freelancer_profiles`, `projects`, and `document_attachments` in migrations `0003` and `0004` (storing Step 6 planned milestones in `projects.draft_milestones` JSONB prior to contract creation) rather than adding unapproved tables.
- **Reason:** Keeps 100% alignment with the approved 35-table ER design while supporting the full 8-step wizard.

## ADR-03: Token Transport & Rehydration Architecture
- **Decision:** Store access tokens only in memory (`Zustand`), refresh tokens in `HttpOnly` path-scoped cookies, and pair state-changing calls with double-submit `X-CSRF-Token` + `Origin` checks.
- **Reason:** Eliminates token theft from `localStorage` XSS while protecting cookie endpoints from CSRF.

## ADR-04: Project Lifecycle Mapping & 14-Transition Matrix
- **Decision:** Map API lifecycle states (`DRAFT`, `UNDER_REVIEW`, `CHANGES_REQUESTED`, `REJECTED`, `PUBLISHED`, `IN_PROGRESS`, `CLOSED`, `CANCELLED`, `EXPIRED`) cleanly onto `projects.(status, moderation_status)` while keeping `status='open' AND moderation_status='approved'` for Block 1.1 discovery indexes and RLS policies.
- **Reason:** Preserves `ix_projects_public_approved_created` and `projects_select_policy` without index/policy churn.

## ADR-05: Fail-Closed Upload Security & Outage Policies
- **Decision:** Upload objects enter private `quarantine/` first; downloads are allowed only from `clean/` when `scan_status == 'clean'` and actor is authorized. Scanner failure/timeout sets `scan_status = 'failed'`, never `clean`.
- **Rate Limit Outage:** Redis sliding-window rate limiter fails closed (`503`) in `production`/`staging` or when `redis_required=True`, with explicit in-memory fallback allowed only in local `development`/`testing` when `redis_required=False`.

## ADR-06: AWS SES & MSG91 `.env` Credential Forwarding
- **Decision:** Read optional `aws_access_key_id`, `aws_secret_access_key`, `aws_session_token` via `Settings` and pass into `boto3.client("ses", ...)` when set, falling back to IAM instance/env credentials otherwise.
- **Reason:** Pydantic Settings uses `extra="ignore"` and does not export `.env` keys into `os.environ`.

## ADR-07: Single Authoritative Knowledge System (`AGENTS.md` + `brain/`)
- **Decision:** Structured `brain/*.md` (`master-memory.md` entry point) indexed from [AGENTS.md](file:///d:/Vorksy/AGENTS.md) and linked from [VORKSY_BRAIN.md](file:///d:/Vorksy/docs/brain/VORKSY_BRAIN.md).
- **Reason:** Eliminates context amnesia and cuts repeated repository discovery overhead.

## ADR-08: Day 2 Phase 1 Staffing Capacity, Contract Immutability & Cross-Party RLS (`G1–G4`)
- **Decision:** (`G1`) Model multi-worker hiring via `projects.required_workers` (`1..100`) and `filled_workers` (`<= required_workers`), preserving the 14-entry `PROJECT_TRANSITION_MATRIX` and keeping `status='open'` until `filled_workers == required_workers -> IN_PROGRESS`; (`G2`) add nullable `applications.availability_note`; (`G3`) enforce column-level commercial immutability on `contracts` via `prevent_contract_terms_mutation()` (`trg_contracts_terms_immutable`) while permitting lifecycle status transitions; (`G4`) support `POST /milestones/{id}/request-changes` + `milestone_submissions.evidence_attachment_ids` (`clean`-only scan gate); expose cross-party user names/privacy-checked contacts solely through `SECURITY DEFINER` helpers (`fn_user_display_name`, `fn_authorized_client_contact`) and non-recursive `projects_select_policy` (`fn_is_project_worker_or_applicant`).
- **Reason:** Prevents capacity race conditions, contract tampering, circular RLS errors, and unauthorized PII disclosure.

## ADR-09: Day 2 Approved Financial, Dispute, Blind Review & Cloud Scope (`G5–G8`)
- **Decision:** (`G5`) Razorpay Route with per-milestone escrow funding and HMAC-SHA256 webhook verification (derived local sandbox keys in dev/testing); (`G6`) `1000 bps` (10%) platform fee + `1800 bps` (18%) GST on fee + `100 bps` (1%) TDS withholding above `tds_annual_threshold_minor`, reconciled via balanced double-entry `TransactionsLedger`; (`G7`) pre-work client refunds + Admin step-up refunds/payout settlements + 7-day dispute evidence window (`resolved_client`/`resolved_freelancer`/`resolved_split`/`closed`); (`G8`) 14-day blind review window (immediate mutual publish on second submission) and Terraform/Vercel IaC authored for Local Sandbox/CI mode.
- **Reason:** Guarantees GAAP debit/credit balance, prevents unilateral review retaliation, and keeps local test runs clean without unprovisioned cloud credentials.

## ADR-10: Block 2.2 Formal Clarifications & 35-Table Boundary
- **Decision:** Keep exact 35-table schema (`alembic 0007` adds metadata columns only, 0 new tables); represent effective-dated fee rules in backend config (`fee_rules_schedule_json`) with immutable `fee_rule_id` + `fee_breakdown_snapshot` persisted on `payments`; charge client milestone face value (INR) with 10% freelancer fee deducted + 18% GST on platform fee metadata & 1% TDS threshold metadata (`fee_calculator_svc.py`); support dual payment gateways (`RazorpayAdapter` + `CashfreeMarketplaceAdapter`) with `Idempotency-Key` header enforcement; store BR-012 5 review dimensions (`quality_of_work`, `communication`, `timeliness`, `professionalism`, `value_for_money`) in `reviews.dimensions` JSONB; author 20 named governance documents under `docs/security/01_...`–`20_...`.
- **Reason:** Preserves `table_count == 35` invariant while delivering full Block 2.2 auditability, dual-gateway extensibility, and transparent GST/TDS metadata disclaimers.

## ADR-11: Three-Service Frontend Architecture & Non-Destructive Legacy Retention (Blocks 1–2)
- **Decision:** Keep existing PostgreSQL `categories` (`construction`, `plumbing`, `painting`, `carpentry`, `maintenance`, `electrical`) intact (`ON DELETE RESTRICT` safety) while refactoring public frontend navigation (`lib/routes.ts`, `config/navigation.ts`, `Header`, `Footer`) around the 3 primary service verticals (`/services/electrical`, `/services/media-production`, `/services/it-solutions`). Keep `WatermarkPreview` strictly honest (`isServerWatermarked` false by default) and `SponsorBanner` strictly scoped to `electrical` (`Vinay Electrical Parts Provider`) with blocked-asset fallback until `vinay-electrical.png` and `vorksy-full-watermark.png` are supplied and server-side Pillow watermarking is implemented in Block 8.
- **Reason:** Prevents breaking historical project data, `43+` existing workflow tests, or security invariants (`no client-side watermark forgery`) during staged Block 2–8 delivery.

## ADR-12: Enterprise RBAC, Three-Type Auth, Worker Specialization & Admin-Only Financial Lock (`0009`)
- **Decision:** Keep canonical DB/API role keys (`client`, `freelancer`, `admin`) while accepting and presenting `Customer / General User`, `Worker / Freelancer`, and `Administrator` portals (`"customer"->"client"`, `"worker"->"freelancer"`). Enforce mandatory immutable `worker_specialization` (`electrical`, `media_production`, `it_solutions`) on `freelancer_profiles` (mutable only by step-up Admin via `POST /api/v1/admin/rbac/workers/{user_id}/specialization`), validated via `spec` JWT claim and `projects_select_policy`. Enforce strict 100% Admin-Only Financial Lock for internal calculations/payouts/ledger and Workers (`freelancer`): strip all internal financial breakdown fields from non-admin project/profile/discovery/application/execution/dispute DTOs, lock `/payouts/*`, `/ledger/my`, `/refunds`, and `/admin/*` to `finance:manage`, restrict financial table SELECT RLS to `admin`/`payment_webhook` except `0011` Customer own-row `payments` access (`C1`), and exclude `admin` from `/clients/*`, `/freelancers/*`, `/projects/*` authoring routes.

## ADR-13: Firebase Auth (`0010`) & Customer Razorpay/UPI Checkout (`0011`, Resolutions `C1–C4`)
- **Decision (`C1–C4`):** Verify Firebase ID tokens (`Email/Password`, `Google`, `GitHub`) server-side in `POST /api/v1/auth/firebase` (`check_revoked=True`, `email_verified`, safe email linking, `ADMIN_SSO_FORBIDDEN` for `/admin/login`) while minting VORKSY RS256 + `HttpOnly` sessions. Re-enable Customer own-milestone payment checkout (`POST /payments/orders`, `POST /payments/verify`, `GET /payments/{id}/status`, `GET /payments/my`, `payments_party_policy` RLS for owning `client` on `payments`) with internal fee breakdown masked (`0` / `None`), keeping Workers excluded (`403` + `0` RLS rows). Add `/admin/payments` + `/admin/payments/export` (`C4`) and `render.yaml` (`Phase 9`), keeping Razorpay Test Mode default until explicit Live Mode cutover.
- **Reason:** Enforces multi-tenant specialization boundaries and zero financial leakage across DB, API, JWT, middleware, and UI while staying strictly within the approved 35-table schema.
