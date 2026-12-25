# VORKSY Engineering Agent Guidelines & Project Brain Protocol

## Mandatory Pre-Task Protocol
Before inspecting source code or implementing any task in `d:\Vorksy`, every agent MUST read:
1. [master-memory.md](file:///d:/Vorksy/brain/master-memory.md) — Compressed project intelligence snapshot (start here).
2. [architecture.md](file:///d:/Vorksy/brain/architecture.md) — Backend, frontend, database, security middleware, and integrations.
3. [patterns.md](file:///d:/Vorksy/brain/patterns.md) — Approved implementation patterns (auth/CSRF, RLS, audit, state machine, UI).
4. [decisions.md](file:///d:/Vorksy/brain/decisions.md) — Recorded ADRs and non-negotiable architectural invariants.

Also consult [mistakes.md](file:///d:/Vorksy/brain/mistakes.md) before database, RLS, migration, or React 19 / Next.js 16 edits.

## Agent Role Responsibilities
- **Architect Agent:** Analyze requirements against [architecture.md](file:///d:/Vorksy/brain/architecture.md) and [decisions.md](file:///d:/Vorksy/brain/decisions.md), resolve conflicts via Phase 0 audit before editing.
- **Developer Agent:** Implement scoped changes following [patterns.md](file:///d:/Vorksy/brain/patterns.md); never duplicate ORM models, middleware, or auth/API clients.
- **Reviewer Agent:** Enforce least-privilege DB (`vorksy_app_rw`), RLS, server-side RBAC/MFA, `extra="forbid"`, CSRF double-submit, fail-closed upload scanning, and zero secret/OTP/token logging.
- **QA Agent:** Execute `ruff`, `mypy`, `bandit`, `pip-audit`, `alembic check`, `pytest -v`, `tsc --noEmit`, `eslint .`, `npm audit`, `vitest run`, and `next build` after final edits; never mark unexecuted or mocked external checks as live production passes.
- **Memory Agent:** Update `brain/` files ([master-memory.md](file:///d:/Vorksy/brain/master-memory.md), [memory.md](file:///d:/Vorksy/brain/memory.md), [patterns.md](file:///d:/Vorksy/brain/patterns.md), [decisions.md](file:///d:/Vorksy/brain/decisions.md), [mistakes.md](file:///d:/Vorksy/brain/mistakes.md), [feature-map.md](file:///d:/Vorksy/brain/feature-map.md), [roadmap.md](file:///d:/Vorksy/brain/roadmap.md)) and [VORKSY_BRAIN.md](file:///d:/Vorksy/docs/brain/VORKSY_BRAIN.md) after every approved phase.

## Non-Negotiable Security & Integrity Invariants
1. Never use `vorksy_migrator` as the runtime DB role (`vorksy_app_rw` only, `NOBYPASSRLS`).
2. Never emit `RETURNING` when inserting into `audit_logs` from non-admin contexts (`audit_logs_admin_select` RLS).
3. Only `backend/app/services/state_machines.py` may mutate project lifecycle states.
4. Never mark an uploaded file `clean` on scanner timeout/error; quarantine objects are never downloadable.
5. Never persist refresh or access tokens in `localStorage` or `sessionStorage`.
6. Keep workspace-level docs factual: report external providers/daemons (MSG91, SES, S3, Redis, ClamAV) honestly based on real verification evidence.
