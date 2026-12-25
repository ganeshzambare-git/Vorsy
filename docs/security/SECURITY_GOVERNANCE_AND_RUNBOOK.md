# VORKSY Security Governance, Monitoring & Release Runbook

## 1. Security Governance Controls
- **Identity & Secrets:** Zero hardcoded credentials in source; Argon2id (`64MB / t=3 / p=4`), RS256 JWT (`15m`, `kid` rotation), 256-bit HttpOnly refresh tokens (`FOR UPDATE` family replay revocation), Fernet-encrypted PyOTP MFA + 5-minute step-up for privileged admin/finance routes.
- **Database Isolation:** Least-privilege runtime role `vorksy_app_rw` (`NOBYPASSRLS`) enforced across transaction-scoped PostgreSQL RLS policies (`app.current_user_id`, `app.current_user_role`). DDL strictly isolated to `vorksy_migrator`. Append-only immutability triggers guard `audit_logs`, `transactions_ledger`, `contact_access_logs`, `security_events`, `password_history`, and commercial `contracts` terms.
- **File Quarantine:** Presigned `PUT` uploads enter private `quarantine/`, undergo ClamAV scan + Pillow EXIF stripping, and move to `clean/` (authorized time-limited `GET`) or `rejected/`. Scanner timeouts fail closed (`failed`).
- **Payments & Reconciliation:** Razorpay Route (`G5`/`G6`) orders & webhooks verify HMAC-SHA256 signatures in constant time, deduplicate gateway events via `UNIQUE(gateway_name, gateway_event_id)`, and enforce balanced double-entry ledger groups (`SUM(debit) == SUM(credit)`).

## 2. Monitoring & Alerting Thresholds
| Signal | Threshold / Condition | Action |
|---|---|---|
| API HTTP 5xx Spike | `>= 10` errors / 2 mins (`AWS/ApplicationELB`) | Page on-call backend engineer; inspect `request_id` logs |
| Ledger Imbalance | `total_debits_minor != total_credits_minor` | Halt payout settlement (`finance:manage` audit alert) |
| Webhook Signature Failure | `>= 5` invalid `X-Razorpay-Signature` calls / 5m | Inspect WAF IP & verify secret rotation |
| ClamAV / Redis Outage | `/health/ready` returns `503` | Fail closed on uploads/rate-limited routes; inspect worker health |

## 3. Backup, DR & Provisioning Verification Status
- PostgreSQL PITR / WAL backup and restore commands are documented in [backup_and_recovery.md](file:///d:/Vorksy/docs/database/backup_and_recovery.md).
- Cloud IaC (`infra/terraform/main.tf`, `ap-south-1`) and Vercel edge configuration (`frontend/vercel.json`) are authored for staging/production provisioning.
- **Local Verification Boundary (`G8`):** Live `aws`, `vercel`, `terraform`, `docker`, `redis-server`, `clamd`, `msg91`, and `razorpay` live keys are not provisioned on this workstation; gateway and external integrations run against verified sandbox/test doubles and Neon `vorksy_db` (`testing` / `main`).
