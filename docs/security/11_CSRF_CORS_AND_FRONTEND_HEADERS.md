# 11 — CSRF, CORS and Frontend Security Headers

**Status:** `IMPLEMENTED` (Verified in backend auth/middleware tests and `frontend/__tests__/middleware.test.ts`)

## Token Transport & CSRF (`backend/app/core/csrf.py`, `frontend/lib/apiclient.ts`)
- Access tokens reside strictly **in memory** inside `useAuthStore` (never written to `localStorage` or `sessionStorage`).
- Refresh cookies use `HttpOnly`, `SameSite=Lax`, and `Secure` (`staging`/`production`).
- All cookie-authenticated and mutating endpoints invoke `validate_origin_and_csrf(request, settings)`, enforcing `Origin` allowlist matching plus constant-time double-submit equality between cookie `vorksy_csrf_token` and header `X-CSRF-Token`.

## Browser Security Headers (`frontend/middleware.ts`, `frontend/vercel.json`)
- Generates a fresh per-request cryptographic CSP nonce (`script-src 'nonce-...' 'strict-dynamic'`), `object-src 'none'`, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and production HSTS headers.
- Enforces single-flight refresh token deduplication (`inFlightRefresh`) and open-redirect rejection (`next` parameter sanitization).
