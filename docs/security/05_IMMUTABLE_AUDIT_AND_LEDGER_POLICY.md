# 05 — Immutable Audit and Ledger Policy

**Status:** `IMPLEMENTED` (Verified against PostgreSQL immutability triggers in `test_database_security.py` and `test_ledger_hardening.py`)

## Protected Append-Only Tables
- `audit_logs`
- `transactions_ledger`
- `contact_access_logs`
- `security_events`
- `password_history`
- Plus column-level commercial-term immutability trigger (`trg_contracts_terms_immutable`) on `contracts`.

## Enforcement & Compensating Reversals
- PostgreSQL trigger function `prevent_immutable_record_mutation()` raises an exception on any `UPDATE` or `DELETE` attempt, even if invoked manually.
- Corrections to financial postings MUST append a compensating entry group via `LedgerService.record_reversal_group(...)` (`debit <-> credit` flip with reason attribution), preserving full historical audit lineage.
- Application writes use Core `insert(...).values(...)` without `RETURNING` so non-admin workflows satisfy `SELECT` isolation policies.
