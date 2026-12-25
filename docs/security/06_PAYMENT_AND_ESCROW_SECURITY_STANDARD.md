# 06 — Payment and Escrow Security Standard

**Status:** `IMPLEMENTED` (Sandbox & `MockTransport` verified; live Razorpay/Cashfree merchant credentials `BLOCKED` pending provisioning)

## Core Controls
- **Decimal Fee Calculation (`backend/app/services/fee_calculator_svc.py`):** Effective-dated rules (`VRK-FEE-2026-01`) use Python `Decimal` (`ROUND_HALF_UP`) converted to `BigInteger` paise. Float inputs are rejected (`INVALID_DECIMAL_INPUT`).
- **Tax Metadata Scope:** Platform fee (`1000 bps`), GST metadata on platform fee (`1800 bps`), and TDS threshold metadata (`100 bps` above annual threshold) are stored as immutable calculation snapshots with explicit disclaimers — not statutory legal/tax determinations.
- **Authoritative Server Amounts (`backend/app/services/payment_service.py`):** `POST /api/v1/payments/orders` loads `Milestone.amount_minor` and `Milestone.currency_code` with `SELECT ... FOR UPDATE` and rejects client-submitted mismatches (`AMOUNT_MISMATCH`, `CURRENCY_MISMATCH`).
- **Mandatory Idempotency:** Requires `Idempotency-Key` HTTP header (`422` if missing) paired with canonical `request_hash` conflict detection (`409 IDEMPOTENCY_CONFLICT` on parameter mutation).
- **Authoritative State Capture:** Browser redirects never finalize escrow. Only verified checkout HMAC signatures (`/payments/verify`), signed webhooks, or `GET /payments/{id}/status?reconcile=true` gateway lookups capture escrow.
