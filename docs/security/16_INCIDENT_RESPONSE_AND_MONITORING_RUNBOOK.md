# 16 — Incident Response and Monitoring Runbook

**Status:** `PARTIALLY IMPLEMENTED` (Structured JSON logging & health endpoints implemented; live CloudWatch/SNS alarms defined in Terraform, `BLOCKED` pending AWS deployment)

## Health Probes (`backend/app/api/v1/health.py`)
- `/api/v1/health/live`: Process liveness probe only (never masks broken dependencies).
- `/api/v1/health/ready`: Verifies live database connectivity (`SELECT 1`) and Redis reachability before returning `200 OK`.

## Alert Thresholds & Response
| Signal | Condition | First-Responder Action |
|---|---|---|
| API HTTP 5xx Spike | `>= 10` errors / 2m | Correlate `request_id` structured JSON logs (`structlog`); check DB/Redis latency |
| Ledger Imbalance | `total_debits_minor != total_credits_minor` in `/admin/finance/summary` | Freeze payout settlement immediately; inspect `entry_group_id` via `/admin/ledger` |
| Invalid Webhooks | `>= 5` `401 INVALID_WEBHOOK_SIGNATURE` / 5m | Inspect caller IP & gateway webhook secret rotation status |
| Malware / Scan Timeout | Repeated `scan_status = 'failed'` or EICAR hit | Keep quarantine objects isolated; inspect ClamAV worker & `quarantine/` prefixes |
