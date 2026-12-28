# VORKSY — Where Ideas Meet Talent

> **India-First, Multi-Vertical Freelancing & Professional Services Marketplace**  
> Connecting Clients with verified specialists across **Electrical Services**, **Video Editing, Ads & Photography**, and **AI & IT Solutions** — engineered with PostgreSQL Row-Level Security, Role-Based Access Control, Firebase SSO, Razorpay UPI Escrow, and Admin-Controlled CMS & Watermarking.

---

## Live Production Showcase

### 1. Hero & Primary Navigation
![VORKSY Hero & Navigation](docs/screenshots/vorksy-hero.jpg)

### 2. Project Registration, 5% Site Referral Commission & Upcoming Offers
![VORKSY Business Announcements & 5% Site Referral Commission](docs/screenshots/vorksy-announcements.png)

---

## Live Deployments

| Surface | URL / Target | Platform |
|---|---|---|
| **Frontend Web App** | [https://vorksy-silk.vercel.app](https://vorksy-silk.vercel.app) | Vercel (`bom1` / Next.js `16.5.1`) |
| **Backend API** | [https://vorsy.onrender.com](https://vorsy.onrender.com) | Render (`uvicorn` / FastAPI `0.168.1`) |
| **API Health Check** | [https://vorsy.onrender.com/api/v1/health/ready](https://vorsy.onrender.com/api/v1/health/ready) | Render + Neon PostgreSQL `16.16` |
| **Source Repository** | [https://github.com/ganeshzambare-git/Vorsy](https://github.com/ganeshzambare-git/Vorsy) | GitHub (`main`) |

---

## Core Service Verticals & Public Routes

| Vertical / Page | Route | Key Capabilities |
|---|---|---|
| **Homepage** | `/` | Hero, 3-card announcement panel, 5% Site Referral Commission, live auto-scrolling community reviews & review submission, 3-vertical discovery, FAQ |
| **Services Hub** | `/services` | Side-by-side comparison of all 3 official service verticals |
| **Electrical Services** | `/services/electrical` | Residential, Commercial & Industrial electrical scopes, 5-constraint validated brief intake, and Electrical-only sponsor showcase |
| **Media Production** | `/services/media-production` | Video Production, Advertising Production, Video Editing, Model/Product/Wedding/Pre-Wedding/Event/Portrait Photography, Model Photoshoot Gallery, and Remote Editing Only mode |
| **AI & IT Solutions** | `/services/it-solutions` | Websites, Landing Pages, CRM, ERP, Enterprise Apps, Custom Apps, Branding/UI-UX, and AI Development & Automation |
| **Referral Program** | `/referral-program` | Pre-launch referral program overview & 5% Site Referral Commission details |
| **Project Discovery** | `/projects` | Public moderated project board (PIN/city/keyword filtering, zero PII) |

---

## Technology Stack

### Frontend (`frontend/`)
- **Framework:** Next.js `16.5.1` (App Router, Turbopack), React `19.1.0`, TypeScript `5.8.3` (strict)
- **Styling & UI:** Tailwind CSS `3.4.17`, VORKSY Brand Palette (`#F04400` Fiery Orange, `#FFD91A` Sunshine Yellow, `#000000` Jet Black, `#D0F030` Neon Lime, `#F7F4ED` Warm Off-White), Radix UI primitives, Lucide icons
- **State & Validation:** Zustand `5.0.5` (in-memory access tokens only), React Hook Form `7.56.4`, Zod `4.6.7`
- **Auth & Payments:** Firebase JS SDK (`Email/Password`, `Google`, `GitHub`), Razorpay Checkout SDK (`UPI`, `GPay`, `PhonePe`, `Paytm`, `Cards`, `Netbanking`)
- **Testing:** Vitest `4.1.12` + Testing Library (`17` test files, `69` tests)

### Backend (`backend/`)
- **Framework:** FastAPI `0.168.1`, Python `3.13.14`, Pydantic `2.14.4` (`extra="forbid"`), `uv` lockfile
- **Database & Migrations:** PostgreSQL `16.16` (Neon), SQLAlchemy `2.0.59` (`asyncpg`), Alembic `1.20.1` (head `0014`, `42` tables)
- **Cache & Background Jobs:** Redis `7` / Celery (`upload_scan_worker.py`, `notification_worker.py`)
- **Security & Media:** Argon2id (`argon2-cffi`), RS256 JWT (`pyjwt`), Fernet-encrypted PyOTP Admin MFA, `nh3` HTML sanitization, ClamAV (`clamd`) + Pillow (`13.0.0`) EXIF stripping & watermarking

---

## Security & Architectural Invariants

1. **Least-Privilege Database Role & RLS:** Runtime connects strictly as `vorksy_app_rw` (`NOBYPASSRLS`, owns `0` tables); migrations run exclusively under `vorksy_migrator`. Transaction-scoped PostgreSQL RLS (`app.current_user_id`, `app.current_user_role`, `app.current_worker_specialization`) resets on every SQLAlchemy `begin` event.
2. **Immutable Audit & Financial Ledgers:** Database triggers (`fn_prevent_immutable_mutation()`) block `UPDATE` and `DELETE` on `audit_logs`, `transactions_ledger`, `contact_access_logs`, `security_events`, and `password_history`.
3. **Three-Portal RBAC & Admin-Only Financial Lock:** Strict isolation between **Customer** (`client`), **Worker** (`freelancer` with locked `electrical` / `media_production` / `it_solutions` specialization), and **Administrator** (`admin` with PyOTP MFA + 5-minute step-up).
4. **Zero Token Persistence in Web Storage:** Access tokens live strictly in memory (`useAuthStore`), refresh tokens stay in `HttpOnly` cookies, and Next.js Edge [middleware.ts](frontend/middleware.ts) enforces CSP nonces and role-gated route access.
5. **Fail-Closed Upload Quarantine:** Uploaded briefs/attachments land in S3 quarantine until scanned by ClamAV and EXIF-stripped by Pillow; watermarked derivatives are served separately from private originals.

---

## Repository Structure

```text
d:\Vorksy\
├── backend/
│   ├── alembic/versions/         # Migrations 0001 -> 0014 (42 PostgreSQL tables + RLS)
│   ├── app/
│   │   ├── api/v1/               # FastAPI routers (auth, profiles, projects, uploads, cms, finance, admin)
│   │   ├── core/                 # Config, RS256 JWT, Argon2id, CSRF, Firebase verifier, rate limiting
│   │   ├── db/                   # Async engine & transaction-scoped RLS session hooks
│   │   ├── integrations/         # Razorpay, Cashfree, MSG91, Amazon SES adapters
│   │   ├── models/               # SQLAlchemy 2.0 ORM models
│   │   ├── schemas/              # Strict Pydantic v2 request/response contracts
│   │   ├── services/             # State machine, ledger, fee calculator, CMS, watermarking, moderation
│   │   └── workers/              # Celery scan & notification workers
│   └── tests/                    # Pytest integration & security suites
├── frontend/
│   ├── app/                      # Next.js App Router ((public), (auth), (client), (freelancer), admin)
│   ├── components/               # UI primitives, landing sections, service showcases, forms, admin consoles
│   ├── lib/                      # API client, Firebase client, Zod schemas, route definitions
│   ├── public/images/            # Brand logos, service & media/electrical/IT imagery
│   ├── stores/                   # Zustand in-memory auth, wizard & UI stores
│   └── __tests__/                # Vitest component & workflow tests
├── docs/                         # Security governance (20 docs), deployment guides, screenshots & Brain index
├── infra/terraform/              # AWS Mumbai (ap-south-1) IaC blueprint
└── render.yaml                   # Render production blueprint for vorksy-api
```

---

## Local Development & Verification

### Backend Setup
```powershell
cd backend
uv sync
uv run alembic -x target=main upgrade head
uv run uvicorn app.main:app --reload --port 8000
```

### Frontend Setup
```powershell
cd frontend
npm install
npm run dev
```

### Quality & Security Verification
```powershell
# Backend
cd backend
uv run alembic check
uv run ruff check app tests
uv run mypy app
uv run bandit -r app -q
uv run pytest -v

# Frontend
cd frontend
npx tsc --noEmit
npm run lint
npx vitest run
npx next build
```

---

## Deployment Configuration

- **Frontend (Vercel):** Root directory `frontend`, configured with `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_APP_NAME`, and `NEXT_PUBLIC_FIREBASE_*` (Email/Password, Google, and GitHub Sign-In enabled for `vorksy-silk.vercel.app`).
- **Backend (Render):** Defined in [render.yaml](render.yaml) (`rootDir: backend`, `alembic upgrade head`, `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, health check `/api/v1/health/ready`).
