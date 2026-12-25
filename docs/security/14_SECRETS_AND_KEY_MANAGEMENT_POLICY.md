# 14 — Secrets and Key Management Policy

**Status:** `PARTIALLY IMPLEMENTED` (Zero source-code secrets & `.env`/Settings injection verified; live AWS Secrets Manager rotation `BLOCKED` pending AWS account provisioning)

## Controls
- **Zero Hardcoded Credentials:** `.env` files are gitignored; `Gitleaks` secret-scanning workflow is configured in `.github/workflows/securityci.yml`.
- **Production Startup Guard (`backend/app/core/config.py`):** `validate_secret_key` rejects placeholder `SECRET_KEY` values in `staging`/`production`; Razorpay and Cashfree adapters raise `ServiceUnavailableError` outside `development`/`testing` when merchant keys are missing.
- **RS256 Key Rotation:** `jwt_public_keys_json` maps multiple `kid` public keys simultaneously alongside `jwt_active_kid` to support zero-downtime JWT verification rotation.
- **MFA Secret Encryption:** Admin TOTP secrets are encrypted at rest via `cryptography.fernet` (`mfa_encryption_key`) rather than stored in plaintext.
- **Target Production Vault:** `infra/terraform/main.tf` declares AWS Secrets Manager (`ap-south-1`) containers for runtime secrets (`BLOCKED` until `terraform apply`).
