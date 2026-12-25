# 17 — Backup and Disaster Recovery Plan

**Status:** `PARTIALLY IMPLEMENTED` (Neon cloud migrations/rollbacks verified; automated AWS RDS PITR & restore drill `BLOCKED` pending AWS provisioning)

## Database Backup & Migration Safety
- Schema changes use versioned forward + reversible Alembic migrations (`0001`–`0007`) tested via `upgrade head -> downgrade -> upgrade head` and `alembic check` (`0` drift on Neon `main` & `testing`).
- Destructive table drops or unapproved column removals are prohibited in production migrations.
- Detailed `pg_dump` / PITR WAL restore commands reside in [backup_and_recovery.md](file:///d:/Vorksy/docs/database/backup_and_recovery.md).

## Target Production Objectives (When AWS RDS `ap-south-1` Provisioned)
- **PostgreSQL RDS Multi-AZ:** Automated snapshots (`35-day` retention) + PITR WAL archiving (`RPO <= 5 minutes`, `RTO <= 30 minutes`).
- **S3 Clean Uploads Bucket:** Bucket versioning + Object Lock (`quarantine/` lifecycle expiration after `7 days`).
- **Mandatory Next Step Before Go-Live:** Execute an isolated backup-restore drill and verify restored `TransactionsLedger` debit == credit reconciliation parity.
