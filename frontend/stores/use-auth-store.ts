"use client";

import { create } from "zustand";

export type WorkerSpecialization = "electrical" | "media_production" | "it_solutions";

export interface AuthUserSummary {
  id: string;
  email: string;
  phone_e164: string | null;
  full_name: string;
  account_type: string;
  role_label?: string;
  worker_specialization?: WorkerSpecialization | null;
  status: string;
  mfa_enabled: boolean;
  mfa_verified: boolean;
  admin_roles: string[];
  permissions: string[];
}

export interface TokenResponsePayload {
  access_token: string;
  token_type: "bearer";
  expires_in_seconds: number;
  csrf_token: string;
  mfa_required: boolean;
  user: AuthUserSummary;
}

interface AuthState {
  accessToken: string | null;
  csrfToken: string | null;
  user: AuthUserSummary | null;
  sessionInitialized: boolean;
  setSession: (payload: Pick<TokenResponsePayload, "access_token" | "csrf_token" | "user">) => void;
  setCsrfToken: (token: string | null) => void;
  setSessionInitialized: (initialized: boolean) => void;
  clearSession: () => void;
}

function syncUiRoleCookies(accountType: string | null) {
  if (typeof document === "undefined") return;
  const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
  if (accountType) {
    document.cookie = `vorksy_session=1; Path=/; SameSite=Lax${secure}`;
    document.cookie = `vorksy_role=${encodeURIComponent(accountType)}; Path=/; SameSite=Lax${secure}`;
  } else {
    document.cookie = `vorksy_session=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
    document.cookie = `vorksy_role=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  }
}

/**
 * Purely in-memory authentication store.
 * Refresh tokens remain in HttpOnly cookies; access tokens are never persisted to localStorage or sessionStorage.
 * Only non-secret UI routing role cookies (`vorksy_session=1`, `vorksy_role`) are synced for Next.js middleware.
 */
export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  csrfToken: null,
  user: null,
  sessionInitialized: false,
  setSession: (payload) => {
    syncUiRoleCookies(payload.user.account_type);
    set({
      accessToken: payload.access_token,
      csrfToken: payload.csrf_token,
      user: payload.user,
      sessionInitialized: true,
    });
  },
  setCsrfToken: (csrfToken) => set({ csrfToken }),
  setSessionInitialized: (sessionInitialized) => set({ sessionInitialized }),
  clearSession: () => {
    syncUiRoleCookies(null);
    set({
      accessToken: null,
      csrfToken: null,
      user: null,
      sessionInitialized: true,
    });
  },
}));
