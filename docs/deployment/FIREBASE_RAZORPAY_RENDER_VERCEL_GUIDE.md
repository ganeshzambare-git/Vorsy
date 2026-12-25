# VORKSY Production Setup Guide: Firebase Auth, Razorpay (UPI/Cards/Netbanking), Render & Vercel

> This guide documents all required environment variables, provider console settings, and pre-deployment verification steps for **VORKSY** (`backend/` on Render + Neon PostgreSQL 16 + Upstash/AWS Redis, `frontend/` on Vercel).  
> **Never commit `.env`, `.env.local`, private PEM keys, Firebase Admin JSON files, or Razorpay secrets.**

---

## 1. Firebase Authentication Setup (Email/Password, Google Sign-In, GitHub Sign-In)

1. Open [Firebase Console](https://console.firebase.google.com/) and create or select the **VORKSY** project.
2. **Register Web App (`</>` icon):**
   - App nickname: `VORKSY Web`
   - Copy the public Web SDK values into **Vercel Environment Variables** (and `frontend/.env.local` for local dev):
     - `NEXT_PUBLIC_FIREBASE_API_KEY`
     - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` (`<project-id>.firebaseapp.com`)
     - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
     - `NEXT_PUBLIC_FIREBASE_APP_ID`
     - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
3. **Enable Sign-in Methods (`Build -> Authentication -> Sign-in method`):**
   - **Email/Password:** Enable.
   - **Google:** Enable and set the Project Support Email.
   - **GitHub:** Copy the Firebase callback URL (`https://<PROJECT_ID>.firebaseapp.com/__/auth/handler`).
     - Open [GitHub Developer Settings](https://github.com/settings/developers) -> **OAuth Apps -> New OAuth App**.
     - **Application name:** `VORKSY`
     - **Homepage URL:** `https://your-vercel-domain.vercel.app` (or `http://localhost:3000` for local testing)
     - **Authorization callback URL:** `https://<PROJECT_ID>.firebaseapp.com/__/auth/handler`
     - Paste **Client ID** and **Client Secret** back into Firebase GitHub Sign-In and **Save**.
4. **Account Linking & Authorized Domains (`Authentication -> Settings`):**
   - Keep **Link accounts that use the same email** enabled so Email, Google, and GitHub sign-ins sharing a verified email resolve cleanly to one account.
   - Under **Authorized domains**, keep `localhost`, add `127.0.0.1`, your `*.vercel.app` domain, and any custom domain (`vorksy.in`).
5. **Firebase Admin SDK Credentials (Render Backend Only):**
   - Go to **Project Settings -> Service accounts -> Generate new private key**.
   - In **Render Environment Variables**, set:
     - `FIREBASE_PROJECT_ID=<your-project-id>`
     - `FIREBASE_SERVICE_ACCOUNT_JSON=<raw minified JSON string>` (or set `FIREBASE_CREDENTIALS_PATH` locally in `backend/.env`).
   - Note: `/admin/login` intentionally forbids Google/GitHub SSO (`ADMIN_SSO_FORBIDDEN`); Administrators continue using Argon2id password + TOTP MFA + 5-minute step-up verification.

---

## 2. Razorpay & UPI Payment Setup (Test Mode -> Live Mode)

1. Open [Razorpay Dashboard](https://dashboard.razorpay.com/).
2. **Start in Test Mode (`rzp_test_...`) before Live Mode (`rzp_live_...`):**
   - Navigate to **Account & Settings -> API Keys -> Generate Key**.
   - Set on **Render Backend** (`backend/.env` locally):
     - `RAZORPAY_KEY_ID`
     - `RAZORPAY_KEY_SECRET`
   - Set on **Vercel Frontend** (`frontend/.env.local` locally):
     - `NEXT_PUBLIC_RAZORPAY_KEY_ID` (public Key ID only — **never** Key Secret or Webhook Secret)
3. **Configure Signed Webhooks (`Account & Settings -> Webhooks`):**
   - **Webhook URL:** `https://<your-render-service>.onrender.com/api/v1/payments/webhooks/razorpay`
   - **Secret:** Generate a strong secret and set `RAZORPAY_WEBHOOK_SECRET` on Render.
   - **Active Events (minimum required):**
     - `payment.authorized`
     - `payment.captured`
     - `payment.failed`
     - `refund.processed`
     - `refund.failed`
4. **Enable UPI & Supported Payment Methods:**
   - Ensure **UPI (Intent / QR / Google Pay / PhonePe / Paytm / BHIM)**, **Cards**, **Netbanking**, and **Wallets** are active on your Razorpay account profile.
   - Note: Customer milestone checkout (`/client/payments/checkout`) relies on backend `POST /api/v1/payments/orders`, HMAC signature verification (`POST /api/v1/payments/verify`), signed webhooks, and `/api/v1/payments/{id}/status` reconciliation — never client redirect flags.
5. **Switching from Test Mode to Live Mode:**
   - Complete Razorpay KYC & bank verification in Razorpay Dashboard.
   - Switch Razorpay Dashboard toggle to **Live Mode**, regenerate Live API Keys and Live Webhook Secret for the production webhook URL, update Render + Vercel environment variables, and verify one low-value INR test transaction before full traffic cutover.

---

## 3. Render Backend Deployment (`render.yaml`)

The root blueprint [render.yaml](file:///d:/Vorksy/render.yaml) configures `vorksy-api`:
- **Root Directory:** `backend`
- **Build Command:** `pip install uv && uv sync --frozen --no-dev`
- **Pre-Deploy Migration Command:** `uv run alembic upgrade head` (uses `MIGRATION_DATABASE_URL` / `vorksy_migrator`)
- **Start Command:** `uv run uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Health Check:** `/api/v1/health/ready`

Required Render `sync: false` secrets & host settings:
- Database & Cache: `DATABASE_URL` (`vorksy_app_rw`, `NOBYPASSRLS`), `MIGRATION_DATABASE_URL` (`vorksy_migrator`), `REDIS_URL`
- Auth & Crypto: `SECRET_KEY`, `JWT_PRIVATE_KEY_PEM`, `JWT_PUBLIC_KEY_PEM`, `JWT_PUBLIC_KEYS_JSON`, `MFA_ENCRYPTION_KEY`
- Origins & Hosts:
  - `FRONTEND_ORIGIN=https://<your-vercel-domain>`
  - `CORS_ORIGINS=["https://<your-vercel-domain>"]`
  - `ALLOWED_HOSTS=["<your-render-service>.onrender.com","api.vorksy.in"]`
- Providers: `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `MSG91_AUTH_KEY`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `SES_SENDER_EMAIL`

---

## 4. Vercel Frontend Deployment (`frontend/`)

1. Import the GitHub repository in Vercel with **Root Directory** set to `frontend`.
2. Add Environment Variables:
   - `NEXT_PUBLIC_APP_NAME=VORKSY`
   - `NEXT_PUBLIC_API_BASE_URL=https://<your-render-service>.onrender.com/api/v1`
   - `NEXT_PUBLIC_APP_URL=https://<your-vercel-domain>`
   - `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
   - `NEXT_PUBLIC_RAZORPAY_KEY_ID`
3. Verify CSP compatibility: [middleware.ts](file:///d:/Vorksy/frontend/middleware.ts) already permits Firebase (`identitytoolkit.googleapis.com`, `securetoken.googleapis.com`, `*.firebaseapp.com`) and Razorpay Checkout (`checkout.razorpay.com`, `api.razorpay.com`, `lumberjack.razorpay.com`). Also ensure `NEXT_PUBLIC_API_BASE_URL` origin is reachable over HTTPS (`connect-src 'self' https:`).
