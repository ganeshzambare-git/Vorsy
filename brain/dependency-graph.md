# VORKSY Dependency Graph

```text
Browser / Client App (Next.js 16 App Router + Tailwind + shadcn/ui)
  ├── frontend/middleware.ts (Per-request CSP nonce, Security Headers, Role Redirects)
  ├── frontend/stores/{use-auth-store,use-project-wizard-store}.ts (In-memory auth + debounced draft queue)
  ├── frontend/lib/{apiclient,api/marketplace}.ts (Single-flight refresh lock, X-CSRF-Token, Block 1.3 & Day 2 APIs)
  └── frontend/components/{client,freelancer,projects,discovery,execution,finance,admin,uploads}/ (Profiles, Dashboards, Wizard, Screens 07-12, Inspector)
        │
        ▼ HTTP/JSON + HttpOnly Cookies
FastAPI Backend (backend/app/main.py — RequestContextMiddleware, Exception Handlers)
  └── backend/app/api/v1/router.py (/api/v1)
        ├── auth.py / admin_rbac.py ──► dependencies/auth.py (RS256 JWT, MFA, 5m Step-Up, RBAC)
        │                                 ├── core/{security,jwt,rate_limit,mfa,csrf}.py
        │                                 └── services/{auth,otp,session,seed}_service.py
        │                                       ├── integrations/{msg91_client,ses_client}.py
        │                                       └── models/{identity,rbac_audit,profiles}.py
        ├── categories.py ──────────────► models/marketplace.py (Category)
        ├── clients.py / freelancers.py ► services/profile_service.py ──► audit_service.py
        │                                 └── models/{profiles,privacy_notifications}.py
        ├── projects.py ────────────────► services/{project_service,project_discovery_svc}.py
        │                                 ├── services/state_machines.py (14 Transitions, BR-001)
        │                                 └── models/{marketplace,rbac_audit}.py
        ├── applications.py ────────────► services/{application_svc,contact_reveal_svc}.py
        │                                 ├── services/{profile_service,audit_service,notification_service}.py
        │                                 └── models/{marketplace,contracts,privacy_notifications}.py
        ├── execution.py ───────────────► services/execution_svc.py ──► refund_payout_service.py
        │                                 ├── services/{storage_service,audit_service,notification_service}.py
        │                                 └── models/{contracts,marketplace,finance}.py
        ├── finance.py / admin_finance.py ► services/{payment,refund_payout,dispute,review,ledger}_service.py
        │                                 ├── integrations/razorpay_client.py (HMAC Checkout/Webhooks)
        │                                 └── models/{finance,contracts,profiles}.py
        ├── notifications.py ───────────► services/notification_service.py ──► Notification
        └── [Phase 2] uploads.py / admin_projects.py
                                          ├── services/{storage,moderation}_service.py
                                          └── workers/upload_scan_worker.py (Celery + ClamAV + Pillow)
        │
        ▼ SQLAlchemy 2.0 Async (vorksy_app_rw, SET LOCAL RLS)
Neon PostgreSQL 16 (vorksy_db — 35 Tables, RLS Policies, Immutable Triggers, Sequences)
  ▲ Migrations only via vorksy_migrator (backend/alembic/versions/0001..0006)
```
