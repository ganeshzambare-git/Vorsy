# 19 — Third-Party Integration Governance

**Status:** `PARTIALLY IMPLEMENTED` (Adapters & HTTP/SDK contracts implemented and test-doubled; live vendor credentials `BLOCKED`)

## External Provider Matrix
| Provider | Purpose | Adapter File | Local Verification Evidence | Live Production Blocker |
|---|---|---|---|---|
| **Razorpay Route** | Orders, Checkout HMAC, Refunds, Payouts, Webhooks | `backend/app/integrations/payments/razorpay.py` | Derived sandbox signatures + `httpx.MockTransport` | Live `RAZORPAY_KEY_ID` / `SECRET` / webhook secret |
| **Cashfree Marketplace** | PG v2023-08-01 Orders, Status Lookup, Refunds, Payouts, Webhooks | `backend/app/integrations/payments/cashfree.py` | Sandbox + `MockTransport` + timestamp replay checks | Live `CASHFREE_APP_ID` / `SECRET_KEY` / webhook secret |
| **MSG91 DLT** | `+91` SMS OTP Delivery | `backend/app/integrations/msg91_client.py` | HTTP transport mock tests | Registered DLT template ID & live auth key |
| **Amazon SES** | Transactional & Notification Emails | `backend/app/integrations/ses_client.py` | Fake boto3 SES dispatch + XSS HTML-escaping test | Live IAM/SES verified domain `vorksy.in` |
| **ClamAV (`clamd`)** | Malware Attachment Scanning | `backend/app/workers/upload_scan_worker.py` | EICAR clean/infected mock scanner tests | Local Docker / ECS `clamd` daemon |
| **Have I Been Pwned** | Breached Password k-Anonymity Check | `backend/app/core/security.py` | SHA-1 prefix test double (`5-char` prefix only) | External HTTPS egress (fails open in config default) |
| **Neon PostgreSQL 16** | Live Managed Cloud Postgres (`main` & `testing`) | `backend/app/db/session.py` | **LIVE VERIFIED** (`vorksy_app_rw` + `vorksy_migrator`) | N/A (Live cloud DB verified!) |
