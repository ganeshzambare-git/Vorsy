# 03 — RBAC and Admin MFA Standard

**Status:** `IMPLEMENTED` (Verified via 5-role permission matrix & TOTP step-up tests)

## Administrative Roles (`backend/app/services/seed_service.py`)
1. `super_admin`: Full platform administration, RBAC role assignment (`platform:configure`), and all audit scopes (`audit:read_all`).
2. `project_reviewer`: Project moderation (`projects:moderate`, `audit:read_projects`). Denied financial/payout/ledger access (`403`).
3. `user_manager`: User lifecycle/verification moderation (`users:manage`, `audit:read_users`).
4. `finance_manager`: Escrow reconciliation, ledger access, payout settlement, refunds, and dispute resolution (`finance:manage`, `audit:read_finance`).
5. `support_manager`: Support ticket triage, review moderation, and dispute handling (`users:view_limited`, `support:manage`, `audit:read_support`).

## Admin MFA & Step-Up Authentication (`backend/app/core/mfa.py`, `app/dependencies/auth.py`)
- TOTP secrets generated with PyOTP and encrypted at rest using Fernet (`mfa_encryption_key`). Single-use time-step replay prevention and hashed recovery codes enforced.
- Sensitive operations (`/admin/roles/assign`, `/admin/payouts/{id}/settle`, `/admin/refunds`, `/admin/disputes/{id}/resolve`, `/admin/reviews/{id}/moderate`) enforce a server-verified **5-minute (`300s`) step-up MFA window** (`mfa_verified_at` bound to session).
