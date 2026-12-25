# 02 — Authentication and Session Policy

**Status:** `IMPLEMENTED` (Verified against Neon `testing` and `fakeredis[lua]`)

## Controls
- **Password Storage (`backend/app/core/security.py`):** Argon2id (`64 MiB`, `time_cost=3`, `parallelism=4`), common/weak password rejection, SHA-1 k-anonymity Have I Been Pwned prefix check, and 5-password hash history (`password_history`).
- **Access Tokens (`backend/app/core/jwt.py`):** RS256 asymmetric signatures (`kid` key rotation via `jwt_public_keys_json`), 15-minute TTL, validated `exp`, `iat`, `iss`, `aud`, `sid`, and `mfa` claims. No passwords, emails, or phone numbers in claims.
- **Refresh Tokens (`backend/app/services/session_service.py`):** 256-bit CSPRNG secret stored as SHA-256 hash inside `user_sessions`, delivered exclusively via `HttpOnly`, `SameSite=Lax`, path-scoped `/api/v1/auth` cookies (`Secure` enforced in staging/production).
- **Atomic Rotation & Replay Protection:** Refresh endpoint locks session row with `SELECT ... FOR UPDATE`; reuse of an already-rotated token immediately revokes the entire `token_family_id`.
- **OTP Lifecycle (`backend/app/services/otp_service.py`):** 6-digit CSPRNG OTP (`+91` / E.164), hashed storage, 5-minute TTL, purpose isolation (`register`, `login`, `password_reset`), resend cooldown, and max-attempt lockout.
