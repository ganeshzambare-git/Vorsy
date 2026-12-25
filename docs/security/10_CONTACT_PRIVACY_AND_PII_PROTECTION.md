# 10 — Contact Privacy and PII Protection

**Status:** `IMPLEMENTED` (Verified in `test_block21_discovery_apps_contracts.py` and `test_reviews_notifications_admin_rbac.py`)

## BR-004 Privacy Enforcement (`backend/app/services/contact_reveal_svc.py`)
- Public discovery (`GET /api/v1/projects`, `/projects/public/{id_or_ref}`) exposes zero client emails, phone numbers, GSTINs, or street addresses.
- Freelancer contact reveal (`GET /api/v1/freelancers/applications/{id}/contact`) requires an active/shortlisted/accepted `Application` owned by the authenticated freelancer (`10/hour` Redis Lua rate limit) and returns `Cache-Control: no-store`.
- Field disclosure is strictly governed by client profile preferences (`share_phone_on_apply`, `share_address_on_apply`), retrieved through PostgreSQL `SECURITY DEFINER` `fn_authorized_client_contact(...)` without exposing raw `users` table `SELECT` access across tenants.
- Every reveal writes an immutable record into `contact_access_logs` (`fields_revealed`, `ip_address`, `user_agent`) and notifies the client (`contact.revealed`).
