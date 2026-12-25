# 12 — Rate Limiting and Abuse Prevention

**Status:** `IMPLEMENTED` (Tested with `fakeredis[lua]`; live standalone Redis 7 daemon `PARTIALLY IMPLEMENTED` pending host Redis provisioning)

## Atomic Sliding-Window Rate Limiter (`backend/app/core/rate_limit.py`)
- Uses Redis Lua scripts (`EVAL`) for atomic sliding-window counters returning standardized `429 Too Many Requests` with accurate `Retry-After` headers.
- Enforced policies:
  - **Login:** `5 / minute / IP` (plus identifier-level throttling).
  - **OTP Request:** `3 / 15 minutes / phone` + `60s` resend cooldown + per-IP controls.
  - **OTP Verification:** Maximum `5` attempts per OTP challenge.
  - **Applications:** `15 / day / freelancer`.
  - **BR-004 Contact Reveal:** `10 / hour / freelancer`.

## Outage Fail-Closed Policy
- When `environment in {"staging", "production"}` OR `redis_required == True`, Redis connection failures fail closed (`503 Service Unavailable`) — rate limiting is never silently bypassed in production.
