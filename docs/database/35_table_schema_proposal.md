# VORKSY — Complete 35-Table Database Architecture & Data Dictionary (Gate 1 Proposal)

> **Status:** `APPROVED — GATE 1 PASSED (2026-12-15)`  
> **Database Engine:** PostgreSQL 16.16 (`vorksy_db`, UTF-8, extensions `pgcrypto`, `pg_trgm`)  
> **Roles:** `vorksy_migrator` (DDL owner) / `vorksy_app_rw` (least-privilege DML runtime, `NOBYPASSRLS`)  
> **Global Design Principles:** UUIDv4 primary keys (`gen_random_uuid()`), UTC `TIMESTAMPTZ` audit columns, ISO 4217 `currency_code` (default `'INR'`), ISO 3166-1 alpha-2 `country_code` (default `'IN'`), E.164 phone format, immutable append-only audit/ledger tables, and strict Row-Level Security (RLS) enforcement.

---

## 1. Complete 35-Table Inventory

### A. Core Tables Explicitly Named in Block 1.1 (18 Tables)

| # | Table Name | Domain | Business Purpose |
|---|---|---|---|
| 1 | `users` | Identity & Auth | Core user account, credentials, verification timestamps, account status, localization |
| 2 | `user_sessions` | Identity & Auth | Refresh-token families, device metadata, session expiry and revocation |
| 3 | `client_profiles` | Profiles | Client/organization profile, billing/tax metadata, verification status |
| 4 | `freelancer_profiles` | Profiles | Freelancer headline, bio, hourly rate, availability, KYC/verification, aggregate stats |
| 5 | `categories` | Taxonomy | Hierarchical service categories & subcategories (`parent_id` self-reference) |
| 6 | `projects` | Marketplace | Client-published projects, budget range, scope, moderation and lifecycle status |
| 7 | `applications` | Marketplace | Freelancer proposals/bids submitted to projects |
| 8 | `assignments` | Marketplace | Shortlisted/assigned project-to-freelancer selection records |
| 9 | `contracts` | Execution | Formal client-freelancer service agreements derived from accepted applications/assignments |
| 10 | `milestones` | Execution | Funded/scheduled contract milestones with amounts, due dates, and statuses |
| 11 | `payments` | Finance | Inbound client escrow/funding payments and platform fee breakdowns |
| 12 | `payouts` | Finance | Outbound freelancer payouts linked to released milestones |
| 13 | `transactions_ledger` | Finance | Double-entry/append-only immutable financial ledger for every monetary movement |
| 14 | `admin_roles` | RBAC | Named administrative roles (`super_admin`, `project_reviewer`, `user_manager`, `finance_manager`, `support_manager`) |
| 15 | `admin_permissions` | RBAC | Granular RBAC permission catalog (`resource:action`) |
| 16 | `password_history` | Security | Immutable historical Argon2id password hashes preventing password reuse |
| 17 | `audit_logs` | Governance | Immutable append-only audit trail of administrative and sensitive system actions |
| 18 | `contact_access_logs` | Privacy & Audit | Immutable log of every authorized reveal/view of protected user contact details |

### B. Proposed Tables Derived from VORKSY Product Requirements (17 Tables)

| # | Table Name | Domain | Business Purpose |
|---|---|---|---|
| 19 | `otp_verifications` | Identity & Auth | Purpose-scoped OTP attempts (phone/email verify, login 2FA, payout/contact confirmation) |
| 20 | `security_events` | Security | Login successes/failures, account lockouts, token reuse detection, suspicious IP telemetry |
| 21 | `user_admin_roles` | RBAC | Many-to-many assignment of `users` to `admin_roles` with grant/expiry/revocation |
| 22 | `admin_role_permissions` | RBAC | Many-to-many mapping of `admin_roles` to `admin_permissions` |
| 23 | `project_moderation_actions` | Governance | Administrative moderation queue & decisions (`approved`, `rejected`, `flagged`, `suspended`) |
| 24 | `skills` | Taxonomy | Canonical skill catalog scoped optionally to categories |
| 25 | `freelancer_skills` | Profiles | Freelancer-to-skill mapping with proficiency level and years of experience |
| 26 | `freelancer_portfolio_items` | Profiles | Freelancer portfolio case studies with category/media links |
| 27 | `freelancer_service_locations` | Profiles | International-ready service regions (`country_code`, `region`, `city`, `is_remote`) |
| 28 | `document_attachments` | Media & Security | Malware-scanned document/image upload registry (projects, portfolio, deliverables, disputes) |
| 29 | `milestone_submissions` | Execution | Freelancer deliverable submissions, revision requests, and client acceptance records |
| 30 | `reviews` | Trust & Safety | Bidirectional contract ratings and reviews with moderation flags |
| 31 | `disputes` | Trust & Safety | Contract/milestone disputes, claimed reason, assigned arbiter, resolution outcome |
| 32 | `payment_gateway_events` | Finance | Idempotent payment gateway webhook/reference log for external PSP reconciliation |
| 33 | `refunds` | Finance | Refund records linked to `payments` and optional `disputes`/`milestones` |
| 34 | `notifications` | Engagement | In-app/email notification queue and read-state tracking |
| 35 | `contact_access_requests` | Privacy & Access | Controlled workflow for requesting and approving off-platform contact visibility |

**Total:** `18 + 17 = 35 tables`.

---

## 2. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    users ||--o{ user_sessions : "has"
    users ||--o{ password_history : "retains"
    users ||--o{ otp_verifications : "verifies"
    users ||--o{ security_events : "records"
    users ||--o| client_profiles : "owns"
    users ||--o| freelancer_profiles : "owns"
    users ||--o{ user_admin_roles : "assigned"
    admin_roles ||--o{ user_admin_roles : "granted_to"
    admin_roles ||--o{ admin_role_permissions : "includes"
    admin_permissions ||--o{ admin_role_permissions : "mapped_to"

    categories ||--o{ categories : "parent_of"
    categories ||--o{ skills : "groups"
    categories ||--o{ projects : "classifies"

    freelancer_profiles ||--o{ freelancer_skills : "lists"
    skills ||--o{ freelancer_skills : "referenced_by"
    freelancer_profiles ||--o{ freelancer_portfolio_items : "showcases"
    freelancer_profiles ||--o{ freelancer_service_locations : "serves"

    client_profiles ||--o{ projects : "publishes"
    projects ||--o{ project_moderation_actions : "moderated_by"
    projects ||--o{ applications : "receives"
    freelancer_profiles ||--o{ applications : "submits"

    projects ||--o{ assignments : "allocates"
    applications ||--o| assignments : "converts_to"
    freelancer_profiles ||--o{ assignments : "assigned_to"

    assignments ||--o| contracts : "formalizes"
    client_profiles ||--o{ contracts : "client_party"
    freelancer_profiles ||--o{ contracts : "freelancer_party"

    contracts ||--o{ milestones : "contains"
    milestones ||--o{ milestone_submissions : "receives"
    contracts ||--o{ reviews : "rated_via"
    contracts ||--o{ disputes : "escalated_to"
    milestones ||--o{ disputes : "subject_of"

    contracts ||--o{ payments : "funded_by"
    milestones ||--o{ payments : "escrow_for"
    payments ||--o{ payment_gateway_events : "tracks_psp"
    payments ||--o{ refunds : "refunded_via"
    milestones ||--o{ payouts : "disburses"
    freelancer_profiles ||--o{ payouts : "receives"
    payments ||--o{ transactions_ledger : "posts"
    payouts ||--o{ transactions_ledger : "posts"
    refunds ||--o{ transactions_ledger : "posts"

    users ||--o{ document_attachments : "uploads"
    users ||--o{ notifications : "receives"
    users ||--o{ audit_logs : "acted_by"
    projects ||--o{ contact_access_requests : "scoped_to"
    contact_access_requests ||--o{ contact_access_logs : "authorizes"
```

---

## 3. Relationship & Integrity Validation

- **Circular Dependencies:** None. `categories.parent_id` is an acyclic tree (enforced in service layer + check `parent_id <> id`). All cross-entity references flow downward from `users` -> profiles -> `projects` -> `applications` -> `assignments` -> `contracts` -> `milestones` -> financial/dispute records.
- **Duplicate Ownership Prevention:** `client_profiles.user_id` and `freelancer_profiles.user_id` each have `UNIQUE` constraints (`1:0..1` per profile type, allowing dual-capability accounts if approved without duplicating user identity).
- **Unsafe Cascade Prevention:** Financial tables (`payments`, `payouts`, `refunds`, `transactions_ledger`), governance tables (`audit_logs`, `contact_access_logs`, `project_moderation_actions`), and legal records (`contracts`, `milestones`, `disputes`) strictly use `ON DELETE RESTRICT` to prevent accidental orphan/audit loss. Soft-deletion (`deleted_at`) is used on `users` and `projects`.
- **Status Consistency:** All status columns use explicit PostgreSQL `CHECK` constraints (portable across Alembic revisions without brittle `ALTER TYPE` lock issues).

---

## 4. Database Data Dictionary (All 35 Tables)

> Common columns unless noted as immutable: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.

### 4.1 Identity, Auth & Security

#### 1. `users`
- **Purpose:** Core user identity and authentication state.
- **Columns:**
  - `id` (`UUID`, PK)
  - `email` (`VARCHAR(255)`, NOT NULL, UNIQUE via `LOWER(email)` functional unique index)
  - `phone_e164` (`VARCHAR(20)`, NULL, UNIQUE when present)
  - `password_hash` (`TEXT`, NOT NULL)
  - `account_type` (`VARCHAR(20)`, NOT NULL, CHECK IN `('client','freelancer','admin')`)
  - `full_name` (`VARCHAR(150)`, NOT NULL)
  - `status` (`VARCHAR(20)`, NOT NULL, DEFAULT `'pending_verification'`, CHECK IN `('pending_verification','active','suspended','locked','deactivated')`)
  - `email_verified_at` (`TIMESTAMPTZ`, NULL)
  - `phone_verified_at` (`TIMESTAMPTZ`, NULL)
  - `mfa_enabled` (`BOOLEAN`, NOT NULL, DEFAULT `false`)
  - `preferred_currency` (`CHAR(3)`, NOT NULL, DEFAULT `'INR'`)
  - `country_code` (`CHAR(2)`, NOT NULL, DEFAULT `'IN'`)
  - `locale` (`VARCHAR(16)`, NOT NULL, DEFAULT `'en-IN'`)
  - `timezone` (`VARCHAR(64)`, NOT NULL, DEFAULT `'Asia/Kolkata'`)
  - `last_login_at` (`TIMESTAMPTZ`, NULL)
  - `deleted_at` (`TIMESTAMPTZ`, NULL)
  - `created_at`, `updated_at` (`TIMESTAMPTZ`, NOT NULL)
- **Indexes:** `uq_users_email_lower`, `ix_users_phone_e164`, `ix_users_status_account_type`.
- **RLS:** Users can read/update only their own row (`id = current_setting('app.current_user_id', true)::uuid`); admin/auth system context controlled via session settings.
- **Classification & Retention:** `RESTRICTED_PII`; soft-delete + anonymized archival after statutory retention (7 years for financial-linked accounts).

#### 2. `user_sessions`
- **Purpose:** Refresh-token session tracking with rotation family detection.
- **Columns:** `id` (PK), `user_id` (`UUID`, FK -> `users.id` ON DELETE CASCADE, NOT NULL), `token_family_id` (`UUID`, NOT NULL), `refresh_token_hash` (`VARCHAR(128)`, NOT NULL, UNIQUE), `ip_address` (`INET`, NULL), `user_agent` (`VARCHAR(512)`, NULL), `expires_at` (`TIMESTAMPTZ`, NOT NULL), `revoked_at` (`TIMESTAMPTZ`, NULL), `revocation_reason` (`VARCHAR(64)`, NULL), `created_at`, `updated_at`.
- **Indexes:** `ix_user_sessions_user_id`, `ix_user_sessions_family_id`, `ix_user_sessions_expires_at`.
- **RLS:** Scoped to `user_id`. **Sensitivity:** `SECRET_AUTH`. **Retention:** Purge 30 days after expiry/revocation.

#### 3. `password_history`
- **Purpose:** Prevent password reuse across recent password changes.
- **Columns:** `id` (PK), `user_id` (`UUID`, FK -> `users.id` ON DELETE CASCADE, NOT NULL), `password_hash` (`TEXT`, NOT NULL), `created_at` (`TIMESTAMPTZ`, NOT NULL, immutable — no `updated_at`).
- **Indexes:** `ix_password_history_user_created` (`user_id`, `created_at DESC`).
- **RLS:** Scoped to auth service / owner; no UPDATE/DELETE by `vorksy_app_rw`. **Sensitivity:** `SECRET_AUTH`. **Retention:** Keep last 5–10 hashes per user.

#### 4. `otp_verifications`
- **Purpose:** Purpose-bound OTP verification & brute-force tracking.
- **Columns:** `id` (PK), `user_id` (`UUID`, FK -> `users.id` ON DELETE CASCADE, NULL), `target_identifier` (`VARCHAR(255)`, NOT NULL), `channel` (`VARCHAR(16)`, NOT NULL, CHECK IN `('email','sms','whatsapp')`), `purpose` (`VARCHAR(32)`, NOT NULL, CHECK IN `('email_verify','phone_verify','login_2fa','password_reset','payout_confirm','contact_reveal')`), `otp_hash` (`VARCHAR(128)`, NOT NULL), `attempt_count` (`SMALLINT`, NOT NULL, DEFAULT `0`, CHECK `attempt_count >= 0`), `max_attempts` (`SMALLINT`, NOT NULL, DEFAULT `5`), `expires_at` (`TIMESTAMPTZ`, NOT NULL), `consumed_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Indexes:** `ix_otp_verifications_lookup` (`target_identifier`, `purpose`, `expires_at DESC`).
- **RLS:** Scoped to `user_id` when authenticated. **Sensitivity:** `SECRET_AUTH`. **Retention:** Purge 7 days post-expiry.

#### 5. `security_events`
- **Purpose:** Append-only login and security event log.
- **Columns:** `id` (PK), `user_id` (`UUID`, FK -> `users.id` ON DELETE SET NULL, NULL), `event_type` (`VARCHAR(48)`, NOT NULL, CHECK IN `('login_success','login_failed','account_locked','password_changed','mfa_enabled','mfa_disabled','session_revoked','token_reuse_detected')`), `ip_address` (`INET`, NULL), `user_agent` (`VARCHAR(512)`, NULL), `metadata` (`JSONB`, NOT NULL, DEFAULT `'{}'::jsonb`), `created_at` (`TIMESTAMPTZ`, NOT NULL).
- **Indexes:** `ix_security_events_user_created`, `ix_security_events_type_created`.
- **RLS:** Read-only to owner (`user_id`) and security admins; append-only (UPDATE/DELETE denied). **Sensitivity:** `SECURITY_AUDIT`. **Retention:** 2 years.

### 4.2 RBAC, Governance & Moderation

#### 6. `admin_roles`
- **Purpose:** Named administrative role definitions.
- **Columns:** `id` (PK), `code` (`VARCHAR(50)`, NOT NULL, UNIQUE), `name` (`VARCHAR(100)`, NOT NULL), `description` (`TEXT`, NULL), `is_system` (`BOOLEAN`, NOT NULL, DEFAULT `true`), `created_at`, `updated_at`.
- **RLS:** Admin read-only for `vorksy_app_rw`. **Sensitivity:** `INTERNAL_CONFIG`.

#### 7. `admin_permissions`
- **Purpose:** Granular permission catalog (`resource:action`).
- **Columns:** `id` (PK), `code` (`VARCHAR(100)`, NOT NULL, UNIQUE), `resource` (`VARCHAR(50)`, NOT NULL), `action` (`VARCHAR(50)`, NOT NULL), `description` (`TEXT`, NULL), `created_at`, `updated_at`.
- **Unique:** `(resource, action)`. **Sensitivity:** `INTERNAL_CONFIG`.

#### 8. `user_admin_roles`
- **Purpose:** Assigns admin roles to users with provenance and expiry.
- **Columns:** `id` (PK), `user_id` (`UUID`, FK -> `users.id` ON DELETE CASCADE, NOT NULL), `role_id` (`UUID`, FK -> `admin_roles.id` ON DELETE RESTRICT, NOT NULL), `assigned_by` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NULL), `assigned_at` (`TIMESTAMPTZ`, NOT NULL, DEFAULT `now()`), `expires_at` (`TIMESTAMPTZ`, NULL), `revoked_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Unique:** `uq_user_admin_roles_user_role` (`user_id`, `role_id`) where `revoked_at IS NULL` (partial unique index).
- **RLS:** Admin-only visibility; user may read own active roles. **Sensitivity:** `SECURITY_CONFIG`.

#### 9. `admin_role_permissions`
- **Purpose:** Maps permissions to administrative roles.
- **Columns:** `id` (PK), `role_id` (`UUID`, FK -> `admin_roles.id` ON DELETE CASCADE, NOT NULL), `permission_id` (`UUID`, FK -> `admin_permissions.id` ON DELETE CASCADE, NOT NULL), `granted_by` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NULL), `created_at` (`TIMESTAMPTZ`, NOT NULL).
- **Unique:** `(role_id, permission_id)`. **Sensitivity:** `SECURITY_CONFIG`.

#### 10. `audit_logs`
- **Purpose:** Immutable audit log for all administrative, financial, and security-sensitive mutations.
- **Columns:** `id` (PK), `actor_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NULL), `actor_role` (`VARCHAR(50)`, NOT NULL), `action` (`VARCHAR(100)`, NOT NULL), `entity_type` (`VARCHAR(64)`, NOT NULL), `entity_id` (`UUID`, NULL), `request_id` (`VARCHAR(64)`, NULL), `ip_address` (`INET`, NULL), `before_state` (`JSONB`, NULL), `after_state` (`JSONB`, NULL), `reason` (`TEXT`, NULL), `created_at` (`TIMESTAMPTZ`, NOT NULL, immutable).
- **Indexes:** `ix_audit_logs_entity` (`entity_type`, `entity_id`, `created_at DESC`), `ix_audit_logs_actor` (`actor_user_id`, `created_at DESC`).
- **Protection & RLS:** Trigger + `REVOKE UPDATE, DELETE` prevents any modification even via DML; `vorksy_app_rw` has `INSERT, SELECT` only; RLS limits `SELECT` to authorized admin contexts. **Retention:** 7 years.

#### 11. `project_moderation_actions`
- **Purpose:** Administrative project moderation review history and enforcement actions.
- **Columns:** `id` (PK), `project_id` (`UUID`, FK -> `projects.id` ON DELETE RESTRICT, NOT NULL), `moderator_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL), `decision` (`VARCHAR(24)`, NOT NULL, CHECK IN `('approved','changes_requested','rejected','flagged','suspended','reinstated')`), `reason_code` (`VARCHAR(64)`, NOT NULL), `notes` (`TEXT`, NULL), `created_at` (`TIMESTAMPTZ`, NOT NULL).
- **Indexes:** `ix_project_moderation_project_created` (`project_id`, `created_at DESC`).
- **RLS:** Visible to moderators and the project's client owner (decision + public reason). **Retention:** 5 years.

### 4.3 Profiles, Skills, Portfolio & Service Locations

#### 12. `client_profiles`
- **Purpose:** Client/company profile and billing verification metadata.
- **Columns:** `id` (PK), `user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL, UNIQUE), `display_name` (`VARCHAR(150)`, NOT NULL), `company_name` (`VARCHAR(150)`, NULL), `client_type` (`VARCHAR(20)`, NOT NULL, DEFAULT `'individual'`, CHECK IN `('individual','business','agency')`), `bio` (`TEXT`, NULL), `country_code` (`CHAR(2)`, NOT NULL, DEFAULT `'IN'`), `city` (`VARCHAR(100)`, NULL), `website_url` (`VARCHAR(500)`, NULL), `tax_id_type` (`VARCHAR(32)`, NULL), `tax_id_last4` (`VARCHAR(8)`, NULL), `verification_status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'unverified'`, CHECK IN `('unverified','pending','verified','rejected')`), `avg_rating` (`NUMERIC(3,2)`, NOT NULL, DEFAULT `0.00`, CHECK `avg_rating >= 0 AND avg_rating <= 5`), `total_reviews` (`INTEGER`, NOT NULL, DEFAULT `0`), `created_at`, `updated_at`.
- **Indexes:** `ix_client_profiles_country_city`.
- **RLS:** Public marketplace read for non-sensitive fields; write restricted to `user_id`. **Sensitivity:** `PII_MIXED`.

#### 13. `freelancer_profiles`
- **Purpose:** Freelancer public profile, rates, availability, and KYC state.
- **Columns:** `id` (PK), `user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL, UNIQUE), `headline` (`VARCHAR(160)`, NOT NULL), `bio` (`TEXT`, NULL), `primary_category_id` (`UUID`, FK -> `categories.id` ON DELETE SET NULL, NULL), `hourly_rate_minor` (`BIGINT`, NULL, CHECK `hourly_rate_minor IS NULL OR hourly_rate_minor >= 0`), `currency_code` (`CHAR(3)`, NOT NULL, DEFAULT `'INR'`), `experience_years` (`SMALLINT`, NOT NULL, DEFAULT `0`, CHECK `experience_years >= 0 AND experience_years <= 70`), `availability_status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'available'`, CHECK IN `('available','limited','unavailable')`), `kyc_status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'unverified'`, CHECK IN `('unverified','pending','verified','rejected')`), `payout_ready` (`BOOLEAN`, NOT NULL, DEFAULT `false`), `avg_rating` (`NUMERIC(3,2)`, NOT NULL, DEFAULT `0.00`), `total_reviews` (`INTEGER`, NOT NULL, DEFAULT `0`), `completed_contracts_count` (`INTEGER`, NOT NULL, DEFAULT `0`), `created_at`, `updated_at`.
- **Indexes:** `ix_freelancer_profiles_category_avail`, `ix_freelancer_profiles_headline_trgm` (GIN `gin_trgm_ops`).
- **RLS:** Public read for verified/active profiles; write restricted to `user_id`.

#### 14. `skills`
- **Purpose:** Canonical marketplace skills dictionary.
- **Columns:** `id` (PK), `category_id` (`UUID`, FK -> `categories.id` ON DELETE SET NULL, NULL), `slug` (`VARCHAR(100)`, NOT NULL, UNIQUE), `name` (`VARCHAR(100)`, NOT NULL, UNIQUE), `is_active` (`BOOLEAN`, NOT NULL, DEFAULT `true`), `created_at`, `updated_at`.
- **Indexes:** `ix_skills_name_trgm` (GIN `gin_trgm_ops`). **Sensitivity:** `PUBLIC`.

#### 15. `freelancer_skills`
- **Purpose:** Maps skills to freelancer profiles.
- **Columns:** `id` (PK), `freelancer_id` (`UUID`, FK -> `freelancer_profiles.id` ON DELETE CASCADE, NOT NULL), `skill_id` (`UUID`, FK -> `skills.id` ON DELETE RESTRICT, NOT NULL), `proficiency` (`VARCHAR(20)`, NOT NULL, DEFAULT `'intermediate'`, CHECK IN `('beginner','intermediate','advanced','expert')`), `years_experience` (`SMALLINT`, NOT NULL, DEFAULT `0`, CHECK `years_experience >= 0`), `created_at`, `updated_at`.
- **Unique:** `(freelancer_id, skill_id)`. **RLS:** Write restricted to profile owner.

#### 16. `freelancer_portfolio_items`
- **Purpose:** Portfolio projects/media showcased by a freelancer.
- **Columns:** `id` (PK), `freelancer_id` (`UUID`, FK -> `freelancer_profiles.id` ON DELETE CASCADE, NOT NULL), `category_id` (`UUID`, FK -> `categories.id` ON DELETE SET NULL, NULL), `title` (`VARCHAR(160)`, NOT NULL), `description` (`TEXT`, NOT NULL), `external_url` (`VARCHAR(500)`, NULL), `cover_attachment_id` (`UUID`, FK -> `document_attachments.id` ON DELETE SET NULL, NULL), `display_order` (`SMALLINT`, NOT NULL, DEFAULT `0`), `is_published` (`BOOLEAN`, NOT NULL, DEFAULT `true`), `created_at`, `updated_at`.
- **Indexes:** `ix_portfolio_freelancer_order` (`freelancer_id`, `display_order`). **RLS:** Public read if `is_published`; write restricted to owner.

#### 17. `freelancer_service_locations`
- **Purpose:** Geographic/remote coverage for physical and digital services (supports India & international expansion).
- **Columns:** `id` (PK), `freelancer_id` (`UUID`, FK -> `freelancer_profiles.id` ON DELETE CASCADE, NOT NULL), `country_code` (`CHAR(2)`, NOT NULL, DEFAULT `'IN'`), `region_state` (`VARCHAR(100)`, NULL), `city` (`VARCHAR(100)`, NULL), `postal_code` (`VARCHAR(20)`, NULL), `is_remote` (`BOOLEAN`, NOT NULL, DEFAULT `true`), `service_radius_km` (`INTEGER`, NULL, CHECK `service_radius_km IS NULL OR service_radius_km >= 0`), `is_primary` (`BOOLEAN`, NOT NULL, DEFAULT `false`), `created_at`, `updated_at`.
- **Indexes:** `ix_service_locations_geo` (`country_code`, `region_state`, `city`). **RLS:** Write restricted to owner.

### 4.4 Taxonomy, Projects, Applications, Assignments & Uploads

#### 18. `categories`
- **Purpose:** Multi-level service taxonomy (top-level categories + subcategories).
- **Columns:** `id` (PK), `parent_id` (`UUID`, FK -> `categories.id` ON DELETE RESTRICT, NULL), `slug` (`VARCHAR(120)`, NOT NULL, UNIQUE), `name` (`VARCHAR(120)`, NOT NULL), `description` (`TEXT`, NULL), `service_mode` (`VARCHAR(20)`, NOT NULL, DEFAULT `'both'`, CHECK IN `('remote','onsite','both')`), `is_active` (`BOOLEAN`, NOT NULL, DEFAULT `true`), `sort_order` (`INTEGER`, NOT NULL, DEFAULT `0`), `created_at`, `updated_at`.
- **Constraints:** `CHECK (parent_id IS NULL OR parent_id <> id)`.
- **Indexes:** `ix_categories_parent_active` (`parent_id`, `is_active`, `sort_order`). **Sensitivity:** `PUBLIC`.

#### 19. `projects`
- **Purpose:** Client service projects published to the marketplace.
- **Columns:** `id` (PK), `client_id` (`UUID`, FK -> `client_profiles.id` ON DELETE RESTRICT, NOT NULL), `category_id` (`UUID`, FK -> `categories.id` ON DELETE RESTRICT, NOT NULL), `title` (`VARCHAR(200)`, NOT NULL), `description` (`TEXT`, NOT NULL), `budget_type` (`VARCHAR(16)`, NOT NULL, CHECK IN `('fixed','hourly','milestone')`), `budget_min_minor` (`BIGINT`, NOT NULL, CHECK `budget_min_minor >= 0`), `budget_max_minor` (`BIGINT`, NOT NULL, CHECK `budget_max_minor >= budget_min_minor`), `currency_code` (`CHAR(3)`, NOT NULL, DEFAULT `'INR'`), `service_mode` (`VARCHAR(16)`, NOT NULL, DEFAULT `'remote'`, CHECK IN `('remote','onsite','hybrid')`), `country_code` (`CHAR(2)`, NOT NULL, DEFAULT `'IN'`), `city` (`VARCHAR(100)`, NULL), `status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'draft'`, CHECK IN `('draft','pending_review','open','paused','in_progress','completed','cancelled','rejected')`), `moderation_status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'pending'`, CHECK IN `('pending','approved','changes_requested','rejected','suspended')`), `application_deadline_at` (`TIMESTAMPTZ`, NULL), `published_at` (`TIMESTAMPTZ`, NULL), `deleted_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Indexes:** `ix_projects_discovery` (`status`, `moderation_status`, `category_id`, `published_at DESC`), `ix_projects_client_status`, `ix_projects_title_trgm` (GIN `gin_trgm_ops`).
- **RLS:** Public read only when `status = 'open' AND moderation_status = 'approved' AND deleted_at IS NULL`; full owner/admin read; write restricted to `client_id` owner or moderator.

#### 20. `applications`
- **Purpose:** Freelancer proposals submitted to open projects.
- **Columns:** `id` (PK), `project_id` (`UUID`, FK -> `projects.id` ON DELETE RESTRICT, NOT NULL), `freelancer_id` (`UUID`, FK -> `freelancer_profiles.id` ON DELETE RESTRICT, NOT NULL), `cover_letter` (`TEXT`, NOT NULL), `proposed_amount_minor` (`BIGINT`, NOT NULL, CHECK `proposed_amount_minor >= 0`), `currency_code` (`CHAR(3)`, NOT NULL, DEFAULT `'INR'`), `estimated_days` (`INTEGER`, NOT NULL, CHECK `estimated_days > 0`), `status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'submitted'`, CHECK IN `('submitted','shortlisted','accepted','rejected','withdrawn')`), `submitted_at` (`TIMESTAMPTZ`, NOT NULL, DEFAULT `now()`), `reviewed_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Unique:** `uq_applications_project_freelancer` (`project_id`, `freelancer_id`) where `status <> 'withdrawn'` (partial unique index).
- **Indexes:** `ix_applications_project_status`, `ix_applications_freelancer_status`.
- **RLS:** Visible only to submitting freelancer, target project's client, and authorized admins.

#### 21. `assignments`
- **Purpose:** Formal freelancer selection/allocation on a project prior to or accompanying contract activation.
- **Columns:** `id` (PK), `project_id` (`UUID`, FK -> `projects.id` ON DELETE RESTRICT, NOT NULL), `application_id` (`UUID`, FK -> `applications.id` ON DELETE RESTRICT, NULL, UNIQUE), `freelancer_id` (`UUID`, FK -> `freelancer_profiles.id` ON DELETE RESTRICT, NOT NULL), `assigned_by_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL), `status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'offered'`, CHECK IN `('offered','accepted','declined','active','cancelled','completed')`), `accepted_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Unique:** Partial unique active assignment per `(project_id, freelancer_id)`.
- **RLS:** Restricted to project client, assigned freelancer, and admins.

#### 22. `document_attachments`
- **Purpose:** Central secure registry for uploaded documents & images (malware scanning, size/MIME enforcement, private object keys).
- **Columns:** `id` (PK), `uploader_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL), `entity_type` (`VARCHAR(32)`, NOT NULL, CHECK IN `('project','application','portfolio','milestone_submission','dispute','kyc_verification')`), `entity_id` (`UUID`, NOT NULL), `storage_bucket` (`VARCHAR(128)`, NOT NULL), `object_key` (`VARCHAR(512)`, NOT NULL, UNIQUE), `original_filename` (`VARCHAR(255)`, NOT NULL), `mime_type` (`VARCHAR(128)`, NOT NULL), `size_bytes` (`BIGINT`, NOT NULL, CHECK `size_bytes > 0`), `sha256_checksum` (`CHAR(64)`, NOT NULL), `scan_status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'pending'`, CHECK IN `('pending','clean','infected','failed')`), `scanned_at` (`TIMESTAMPTZ`, NULL), `is_public` (`BOOLEAN`, NOT NULL, DEFAULT `false`), `deleted_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Indexes:** `ix_document_attachments_entity` (`entity_type`, `entity_id`), `ix_document_attachments_uploader`.
- **RLS:** Read restricted to uploader, entity counterparties (when `scan_status = 'clean'`), or public only if `is_public = true AND scan_status = 'clean'`.

### 4.5 Contracts, Milestones, Deliverables, Reviews & Disputes

#### 23. `contracts`
- **Purpose:** Binding service agreement between client and freelancer.
- **Columns:** `id` (PK), `contract_number` (`VARCHAR(40)`, NOT NULL, UNIQUE), `project_id` (`UUID`, FK -> `projects.id` ON DELETE RESTRICT, NOT NULL), `assignment_id` (`UUID`, FK -> `assignments.id` ON DELETE RESTRICT, NOT NULL, UNIQUE), `client_id` (`UUID`, FK -> `client_profiles.id` ON DELETE RESTRICT, NOT NULL), `freelancer_id` (`UUID`, FK -> `freelancer_profiles.id` ON DELETE RESTRICT, NOT NULL), `title` (`VARCHAR(200)`, NOT NULL), `terms_snapshot` (`JSONB`, NOT NULL), `total_amount_minor` (`BIGINT`, NOT NULL, CHECK `total_amount_minor >= 0`), `currency_code` (`CHAR(3)`, NOT NULL, DEFAULT `'INR'`), `platform_fee_bps` (`INTEGER`, NOT NULL, CHECK `platform_fee_bps >= 0 AND platform_fee_bps <= 5000`), `status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'pending_signatures'`, CHECK IN `('pending_signatures','active','paused','disputed','completed','terminated')`), `client_accepted_at` (`TIMESTAMPTZ`, NULL), `freelancer_accepted_at` (`TIMESTAMPTZ`, NULL), `completed_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Indexes:** `ix_contracts_client_status`, `ix_contracts_freelancer_status`.
- **RLS:** Strictly restricted to `client_id` owner, `freelancer_id` owner, and authorized admins.

#### 24. `milestones`
- **Purpose:** Contract payment/delivery milestones.
- **Columns:** `id` (PK), `contract_id` (`UUID`, FK -> `contracts.id` ON DELETE RESTRICT, NOT NULL), `sequence_no` (`SMALLINT`, NOT NULL, CHECK `sequence_no > 0`), `title` (`VARCHAR(200)`, NOT NULL), `description` (`TEXT`, NULL), `amount_minor` (`BIGINT`, NOT NULL, CHECK `amount_minor > 0`), `currency_code` (`CHAR(3)`, NOT NULL, DEFAULT `'INR'`), `due_at` (`TIMESTAMPTZ`, NULL), `status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'planned'`, CHECK IN `('planned','funded','in_progress','submitted','changes_requested','approved','released','disputed','refunded','cancelled')`), `funded_at` (`TIMESTAMPTZ`, NULL), `approved_at` (`TIMESTAMPTZ`, NULL), `released_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Unique:** `(contract_id, sequence_no)`.
- **RLS:** Inherited via contract parties (`client_id`, `freelancer_id`) and admins.

#### 25. `milestone_submissions`
- **Purpose:** Deliverable submission & review iterations per milestone.
- **Columns:** `id` (PK), `milestone_id` (`UUID`, FK -> `milestones.id` ON DELETE RESTRICT, NOT NULL), `submitted_by_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL), `submission_no` (`SMALLINT`, NOT NULL, CHECK `submission_no > 0`), `summary` (`TEXT`, NOT NULL), `status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'submitted'`, CHECK IN `('submitted','under_review','approved','changes_requested')`), `reviewed_by_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NULL), `review_notes` (`TEXT`, NULL), `reviewed_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Unique:** `(milestone_id, submission_no)`.
- **RLS:** Restricted to contract parties and admins.

#### 26. `reviews`
- **Purpose:** Verified bidirectional contract ratings and written feedback.
- **Columns:** `id` (PK), `contract_id` (`UUID`, FK -> `contracts.id` ON DELETE RESTRICT, NOT NULL), `reviewer_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL), `reviewee_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL), `rating` (`SMALLINT`, NOT NULL, CHECK `rating BETWEEN 1 AND 5`), `comment` (`TEXT`, NULL), `is_published` (`BOOLEAN`, NOT NULL, DEFAULT `true`), `moderated_status` (`VARCHAR(20)`, NOT NULL, DEFAULT `'visible'`, CHECK IN `('visible','flagged','hidden')`), `created_at`, `updated_at`.
- **Unique:** `(contract_id, reviewer_user_id)`. **Check:** `reviewer_user_id <> reviewee_user_id`.
- **RLS:** Public read when `is_published = true AND moderated_status = 'visible'`.

#### 27. `disputes`
- **Purpose:** Formal dispute resolution workflow for contracts/milestones.
- **Columns:** `id` (PK), `contract_id` (`UUID`, FK -> `contracts.id` ON DELETE RESTRICT, NOT NULL), `milestone_id` (`UUID`, FK -> `milestones.id` ON DELETE RESTRICT, NULL), `opened_by_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL), `assigned_admin_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NULL), `reason_code` (`VARCHAR(48)`, NOT NULL), `description` (`TEXT`, NOT NULL), `status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'open'`, CHECK IN `('open','under_review','awaiting_evidence','resolved_client','resolved_freelancer','resolved_split','closed')`), `resolution_notes` (`TEXT`, NULL), `resolved_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Indexes:** `ix_disputes_status_created`. **RLS:** Restricted to contract parties and dispute admins.

### 4.6 Payments, Payouts, Gateway Events, Refunds & Ledger

#### 28. `payments`
- **Purpose:** Client inbound payments funding contracts/milestones.
- **Columns:** `id` (PK), `contract_id` (`UUID`, FK -> `contracts.id` ON DELETE RESTRICT, NOT NULL), `milestone_id` (`UUID`, FK -> `milestones.id` ON DELETE RESTRICT, NULL), `payer_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL), `idempotency_key` (`VARCHAR(128)`, NOT NULL, UNIQUE), `gateway_name` (`VARCHAR(32)`, NOT NULL), `gateway_order_id` (`VARCHAR(128)`, NULL), `gateway_payment_id` (`VARCHAR(128)`, NULL), `gross_amount_minor` (`BIGINT`, NOT NULL, CHECK `gross_amount_minor > 0`), `platform_fee_minor` (`BIGINT`, NOT NULL, DEFAULT `0`, CHECK `platform_fee_minor >= 0`), `tax_minor` (`BIGINT`, NOT NULL, DEFAULT `0`, CHECK `tax_minor >= 0`), `net_escrow_minor` (`BIGINT`, NOT NULL, CHECK `net_escrow_minor >= 0`), `currency_code` (`CHAR(3)`, NOT NULL, DEFAULT `'INR'`), `status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'initiated'`, CHECK IN `('initiated','pending','captured','failed','refunded','partially_refunded')`), `captured_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Indexes:** `ix_payments_contract_status`, `ix_payments_gateway_payment_id`.
- **RLS:** Read restricted to `payer_user_id`, contract counterparty, and finance admins.

#### 29. `payouts`
- **Purpose:** Platform-managed disbursements to freelancers.
- **Columns:** `id` (PK), `freelancer_id` (`UUID`, FK -> `freelancer_profiles.id` ON DELETE RESTRICT, NOT NULL), `milestone_id` (`UUID`, FK -> `milestones.id` ON DELETE RESTRICT, NOT NULL), `idempotency_key` (`VARCHAR(128)`, NOT NULL, UNIQUE), `gateway_name` (`VARCHAR(32)`, NOT NULL), `gateway_payout_id` (`VARCHAR(128)`, NULL), `gross_amount_minor` (`BIGINT`, NOT NULL, CHECK `gross_amount_minor > 0`), `withholding_tax_minor` (`BIGINT`, NOT NULL, DEFAULT `0`, CHECK `withholding_tax_minor >= 0`), `net_payout_minor` (`BIGINT`, NOT NULL, CHECK `net_payout_minor >= 0`), `currency_code` (`CHAR(3)`, NOT NULL, DEFAULT `'INR'`), `status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'queued'`, CHECK IN `('queued','processing','settled','failed','reversed')`), `failure_reason` (`TEXT`, NULL), `settled_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Indexes:** `ix_payouts_freelancer_status`, `ix_payouts_milestone`.
- **RLS:** Restricted to recipient freelancer and finance admins.

#### 30. `transactions_ledger`
- **Purpose:** Immutable financial ledger recording all credits/debits across platform accounts.
- **Columns:** `id` (PK), `entry_group_id` (`UUID`, NOT NULL), `account_scope` (`VARCHAR(32)`, NOT NULL, CHECK IN `('client_funding','platform_escrow','platform_revenue','tax_payable','freelancer_payable','refund_clearing')`), `owner_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NULL), `payment_id` (`UUID`, FK -> `payments.id` ON DELETE RESTRICT, NULL), `payout_id` (`UUID`, FK -> `payouts.id` ON DELETE RESTRICT, NULL), `refund_id` (`UUID`, FK -> `refunds.id` ON DELETE RESTRICT, NULL), `direction` (`VARCHAR(6)`, NOT NULL, CHECK IN `('debit','credit')`), `amount_minor` (`BIGINT`, NOT NULL, CHECK `amount_minor > 0`), `currency_code` (`CHAR(3)`, NOT NULL, DEFAULT `'INR'`), `description` (`VARCHAR(255)`, NOT NULL), `created_at` (`TIMESTAMPTZ`, NOT NULL, immutable).
- **Indexes:** `ix_ledger_group`, `ix_ledger_owner_created`.
- **Protection & RLS:** Append-only (`REVOKE UPDATE, DELETE` + immutability trigger). **Retention:** 7+ years statutory financial retention.

#### 31. `payment_gateway_events`
- **Purpose:** Idempotent storage of payment gateway webhook payloads and reference events.
- **Columns:** `id` (PK), `payment_id` (`UUID`, FK -> `payments.id` ON DELETE RESTRICT, NULL), `gateway_name` (`VARCHAR(32)`, NOT NULL), `gateway_event_id` (`VARCHAR(128)`, NOT NULL), `event_type` (`VARCHAR(64)`, NOT NULL), `signature_verified` (`BOOLEAN`, NOT NULL, DEFAULT `false`), `processing_status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'received'`, CHECK IN `('received','processed','ignored','failed')`), `payload` (`JSONB`, NOT NULL), `received_at` (`TIMESTAMPTZ`, NOT NULL, DEFAULT `now()`), `processed_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Unique:** `(gateway_name, gateway_event_id)`. **RLS:** Restricted to payment service / finance admins.

#### 32. `refunds`
- **Purpose:** Tracks full or partial refunds against captured payments.
- **Columns:** `id` (PK), `payment_id` (`UUID`, FK -> `payments.id` ON DELETE RESTRICT, NOT NULL), `dispute_id` (`UUID`, FK -> `disputes.id` ON DELETE RESTRICT, NULL), `initiated_by_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL), `idempotency_key` (`VARCHAR(128)`, NOT NULL, UNIQUE), `gateway_refund_id` (`VARCHAR(128)`, NULL), `amount_minor` (`BIGINT`, NOT NULL, CHECK `amount_minor > 0`), `currency_code` (`CHAR(3)`, NOT NULL, DEFAULT `'INR'`), `reason` (`TEXT`, NOT NULL), `status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'requested'`, CHECK IN `('requested','processing','succeeded','failed')`), `processed_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Indexes:** `ix_refunds_payment_status`. **RLS:** Restricted to payment parties and finance admins.

### 4.7 Notifications & Controlled Contact Visibility

#### 33. `notifications`
- **Purpose:** User notifications across workflow, moderation, and payment events.
- **Columns:** `id` (PK), `user_id` (`UUID`, FK -> `users.id` ON DELETE CASCADE, NOT NULL), `category` (`VARCHAR(32)`, NOT NULL), `title` (`VARCHAR(160)`, NOT NULL), `body` (`TEXT`, NOT NULL), `action_url` (`VARCHAR(500)`, NULL), `metadata` (`JSONB`, NOT NULL, DEFAULT `'{}'::jsonb`), `is_read` (`BOOLEAN`, NOT NULL, DEFAULT `false`), `read_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Indexes:** `ix_notifications_user_unread` (`user_id`, `is_read`, `created_at DESC`).
- **RLS:** Strictly scoped to `user_id`.

#### 34. `contact_access_requests`
- **Purpose:** Controlled request/approval workflow governing when protected contact information (email/phone) may be revealed between parties.
- **Columns:** `id` (PK), `requester_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL), `target_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL), `project_id` (`UUID`, FK -> `projects.id` ON DELETE RESTRICT, NULL), `contract_id` (`UUID`, FK -> `contracts.id` ON DELETE RESTRICT, NULL), `reason` (`TEXT`, NOT NULL), `status` (`VARCHAR(24)`, NOT NULL, DEFAULT `'pending'`, CHECK IN `('pending','approved','denied','revoked','expired')`), `approved_by_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NULL), `decided_at` (`TIMESTAMPTZ`, NULL), `expires_at` (`TIMESTAMPTZ`, NULL), `created_at`, `updated_at`.
- **Check:** `requester_user_id <> target_user_id`.
- **Indexes:** `ix_contact_requests_parties` (`requester_user_id`, `target_user_id`, `status`).
- **RLS:** Visible to requester, target, and admins.

#### 35. `contact_access_logs`
- **Purpose:** Immutable audit record created every time contact information is accessed/revealed.
- **Columns:** `id` (PK), `access_request_id` (`UUID`, FK -> `contact_access_requests.id` ON DELETE RESTRICT, NULL), `viewer_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL), `subject_user_id` (`UUID`, FK -> `users.id` ON DELETE RESTRICT, NOT NULL), `fields_revealed` (`TEXT[]`, NOT NULL), `ip_address` (`INET`, NULL), `user_agent` (`VARCHAR(512)`, NULL), `created_at` (`TIMESTAMPTZ`, NOT NULL, immutable).
- **Indexes:** `ix_contact_access_logs_subject_created` (`subject_user_id`, `created_at DESC`).
- **Protection & RLS:** Append-only (`REVOKE UPDATE, DELETE` + immutability trigger). Visible to `subject_user_id` and privacy/security admins.

---

## 5. Requirement-to-Table Traceability Matrix

| Product Capability (Block 1.1 Section 1.1) | Mapped Tables |
|---|---|
| Multi-service category publishing & discovery | `categories`, `skills`, `projects`, `project_moderation_actions` |
| Freelancer profiles & service offerings | `freelancer_profiles`, `freelancer_skills`, `freelancer_portfolio_items`, `freelancer_service_locations` |
| Client profiles | `client_profiles` |
| Project applications & selection | `applications`, `assignments` |
| Contracts & milestone workflows | `contracts`, `milestones`, `milestone_submissions`, `reviews`, `disputes` |
| Platform-managed payments & payouts | `payments`, `payouts`, `transactions_ledger`, `payment_gateway_events`, `refunds` |
| Controlled contact-information visibility | `contact_access_requests`, `contact_access_logs` |
| Administrative moderation & RBAC | `admin_roles`, `admin_permissions`, `user_admin_roles`, `admin_role_permissions`, `project_moderation_actions`, `audit_logs` |
| Authentication, security & notifications | `users`, `user_sessions`, `password_history`, `otp_verifications`, `security_events`, `notifications` |
| Secure document & image uploads | `document_attachments` |

---

## 6. Schema Approval Record (Gate 1)

- **Proposed By:** Lead Architect / AI Engineering Agent
- **Date:** 2026-12-15
- **Gate 1 Status:** **APPROVED** by user on 2026-12-15 (`yess`). Proceeding to Phase 4 SQLAlchemy models & Alembic migrations (`0001` & `0002`).
