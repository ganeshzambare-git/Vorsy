# 07 — Webhook Security and Replay Protection

**Status:** `IMPLEMENTED` (Verified for both Razorpay and Cashfree via `test_webhooks_and_reconciliation.py`)

## Endpoint & Raw-Body Verification (`backend/app/api/v1/finance.py`)
- Unified endpoint: `POST /api/v1/payments/webhooks/{provider}` (`razorpay`, `cashfree`; unknown providers fail closed with `422`), plus legacy `/api/v1/webhooks/razorpay`.
- Raw request bytes (`await request.body()`) are verified in constant time **before** JSON deserialization (`InvalidSignature -> 401 INVALID_WEBHOOK_SIGNATURE`).
- **Razorpay:** Verifies HMAC-SHA256 `X-Razorpay-Signature` over raw bytes.
- **Cashfree:** Verifies base64 HMAC-SHA256 `x-webhook-signature` over `timestamp + raw_body` and enforces `x-webhook-timestamp` replay skew tolerance (`<= 300s`).

## Deduplication & Reconciliation (`backend/app/services/payment_service.py`)
- Persists every verified event into `payment_gateway_events` enforcing `UNIQUE(gateway_name, gateway_event_id)`. Duplicate deliveries return `200 OK` (`duplicate: true`) with zero duplicate ledger effects.
- Validates webhook `amount_minor` and `currency` against stored `Payment` rows (`payment.webhook_amount_mismatch` audit + `failed` status) and ignores late captures on already failed/refunded orders (`payment.webhook_out_of_order_ignored`).
