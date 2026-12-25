# 18 — Cloud and DevSecOps CI Standard

**Status:** `PARTIALLY IMPLEMENTED` (Local CI tools passing & workflow authored; remote GitHub runner, Terraform apply & Vercel deploy `BLOCKED` pending external tokens)

## Automated Pipeline (`.github/workflows/securityci.yml`)
- **Backend Quality & Security:** `ruff check`, `mypy app`, `bandit -c pyproject.toml -r app` (`0` suppressed `#nosec` issues), `pip-audit`, `alembic check`, and `pytest -v`.
- **Frontend Quality & Security:** `tsc --noEmit`, `eslint .`, `npm audit --audit-level=high`, `vitest run`, and `next build`.
- **Secrets Scanning:** Gitleaks configuration checked in; **note:** standalone `gitleaks` binary is absent from this local Windows workstation and runs in CI.

## Cloud Infrastructure-as-Code (`infra/terraform/`, `frontend/vercel.json`, `docker-compose.yml`)
- **AWS Mumbai (`ap-south-1`):** VPC subnets, RDS PostgreSQL 16 module blocks, ElastiCache Redis 7, private S3 quarantine/clean buckets, KMS CMK definitions, and ECS/worker roles defined in `infra/terraform/main.tf` (validatable/applicable once AWS CLI & account credentials are configured).
- **Vercel (`frontend/vercel.json`):** Configured security headers and SPA/SSR routing rules.
