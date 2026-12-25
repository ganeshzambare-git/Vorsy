import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import LoginPage from "@/app/(auth)/login/page";
import RegisterPage from "@/app/(auth)/register/page";
import ResetPasswordPage from "@/app/(auth)/reset-password/page";
import VerifyOtpPage from "@/app/(auth)/verify-otp/page";
import AdminMfaVerifyPage from "@/app/admin/mfa-verify/page";
import { Header } from "@/components/layout/header";
import {
  ApiClientError,
  apiRequest,
  getSafePostAuthRedirect,
} from "@/lib/apiclient";
import { useAuthStore } from "@/stores/use-auth-store";

const mockPush = vi.fn();
const mockRefresh = vi.fn();
let currentSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh, replace: vi.fn() }),
  useSearchParams: () => currentSearchParams,
  usePathname: () => "/",
}));

function makeTokenPayload(overrides: Record<string, unknown> = {}) {
  return {
    access_token: "header.payload.signature",
    token_type: "bearer",
    expires_in_seconds: 900,
    csrf_token: "csrf-token-xyz",
    mfa_required: false,
    user: {
      id: "00000000-0000-0000-0000-000000000001",
      email: "user@example.com",
      phone_e164: "+919876543210",
      full_name: "Aarav Sharma",
      account_type: "client",
      status: "active",
      mfa_enabled: false,
      mfa_verified: true,
      admin_roles: [],
      permissions: [],
    },
    ...overrides,
  };
}

describe("Phase 5 API Client, Auth Integration & Security Controls", () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
    document.cookie = "vorksy_csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    document.cookie = "vorksy_session=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    currentSearchParams = new URLSearchParams();
    mockPush.mockReset();
    mockRefresh.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("executes single-flight refresh for concurrent 401 responses and attaches CSRF headers", async () => {
    useAuthStore.getState().setSession(makeTokenPayload({ access_token: "expired-token" }));
    document.cookie = "vorksy_csrf_token=cookie-csrf-123; path=/";

    let refreshCount = 0;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const headers = new Headers(init?.headers);

      if (url.endsWith("/auth/refresh")) {
        refreshCount += 1;
        expect(headers.get("X-CSRF-Token")).toBe("cookie-csrf-123");
        return new Response(
          JSON.stringify(
            makeTokenPayload({
              access_token: "fresh-access-token",
              csrf_token: "fresh-csrf",
            }),
          ),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.endsWith("/protected-data")) {
        if (headers.get("Authorization") === "Bearer expired-token") {
          return new Response(
            JSON.stringify({ error: { code: "TOKEN_EXPIRED", message: "Expired" } }),
            { status: 401, headers: { "Content-Type": "application/json" } },
          );
        }
        expect(headers.get("Authorization")).toBe("Bearer fresh-access-token");
        expect(headers.get("X-CSRF-Token")).toBe("cookie-csrf-123");
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      throw new Error(`Unexpected URL: ${url}`);
    });

    const [res1, res2] = await Promise.all([
      apiRequest<{ ok: boolean }>("/protected-data", { method: "POST", body: { a: 1 } }),
      apiRequest<{ ok: boolean }>("/protected-data", { method: "POST", body: { a: 2 } }),
    ]);

    expect(res1.ok).toBe(true);
    expect(res2.ok).toBe(true);
    expect(refreshCount).toBe(1);
    expect(useAuthStore.getState().accessToken).toBe("fresh-access-token");
    expect(fetchMock).toHaveBeenCalled();
  });

  it("clears auth state and throws SESSION_EXPIRED without refresh loops when refresh fails", async () => {
    useAuthStore.getState().setSession(makeTokenPayload({ access_token: "stale-token" }));
    let refreshCalls = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) {
        refreshCalls += 1;
        return new Response(JSON.stringify({ error: { message: "Revoked" } }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: { message: "Expired" } }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    });

    await expect(apiRequest("/protected-resource")).rejects.toMatchObject({
      status: 401,
      code: "SESSION_EXPIRED",
    } satisfies Partial<ApiClientError>);

    expect(refreshCalls).toBe(1);
    expect(useAuthStore.getState().accessToken).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("rejects open redirects and never persists tokens to localStorage or sessionStorage", async () => {
    expect(getSafePostAuthRedirect("https://evil.example/phish", "client")).toBe("/client");
    expect(getSafePostAuthRedirect("//evil.example/admin", "admin")).toBe("/admin");
    expect(getSafePostAuthRedirect("/client/projects?tab=active", "client")).toBe(
      "/client/projects?tab=active",
    );

    const localSetSpy = vi.spyOn(Storage.prototype, "setItem");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(makeTokenPayload()), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(<LoginPage />);
    fireEvent.click(screen.getByRole("radio", { name: /Customer \/ General User/i }));
    fireEvent.click(screen.getByRole("button", { name: /Continue to Sign In/i }));
    fireEvent.change(screen.getByLabelText("Email or mobile number"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Vorksy#Strong2026!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/client");
    });
    expect(useAuthStore.getState().accessToken).toBe("header.payload.signature");
    expect(localSetSpy).not.toHaveBeenCalled();
  });

  it("integrates /register and /verify-otp with backend APIs and surfaces errors", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user_id: "00000000-0000-0000-0000-000000000099",
          account_type: "freelancer",
          status: "pending_verification",
          verification_channel: "sms",
          message: "Account created.",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      ),
    );

    const { unmount: uReg } = render(<RegisterPage />);
    fireEvent.click(screen.getByRole("radio", { name: /Worker \/ Freelancer/i }));
    fireEvent.click(screen.getByRole("radio", { name: /Electrical Freelancer/i }));
    fireEvent.click(screen.getByRole("button", { name: /Continue to Account Registration/i }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Priya Nair" } });
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "priya@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Mobile number"), { target: { value: "9876543210" } });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Vorksy#Strong2026!" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "Vorksy#Strong2026!" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith(
        "/verify-otp?identifier=%2B919876543210&purpose=phone_verify",
      );
    });
    uReg();

    currentSearchParams = new URLSearchParams("identifier=%2B919876543210&purpose=phone_verify");
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: { code: "OTP_INVALID", message: "Invalid verification code." } }),
        { status: 422, headers: { "Content-Type": "application/json" } },
      ),
    );
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Verification completed successfully." }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(<VerifyOtpPage />);
    fireEvent.change(screen.getByLabelText("Digit 1 of 6"), { target: { value: "111111" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify Code" }));
    await waitFor(() => {
      expect(screen.getByText("Invalid verification code.")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Digit 1 of 6"), { target: { value: "654321" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify Code" }));
    await waitFor(() => {
      expect(screen.getByText("Verification completed successfully.")).toBeInTheDocument();
    });
  });

  it("integrates /reset-password, MFA-required /login -> /admin/mfa-verify, and logout", async () => {
    currentSearchParams = new URLSearchParams("identifier=admin@example.com");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Password updated successfully." }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

    const { unmount: uReset } = render(<ResetPasswordPage />);
    fireEvent.change(screen.getByLabelText("Digit 1 of 6"), { target: { value: "123456" } });
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "Vorksy#NewResetPass2026!" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "Vorksy#NewResetPass2026!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reset Password" }));
    await waitFor(() => {
      expect(screen.getByText("Password updated successfully.")).toBeInTheDocument();
    });
    uReset();

    // Admin login requiring MFA
    currentSearchParams = new URLSearchParams();
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify(
          makeTokenPayload({
            mfa_required: true,
            user: {
              id: "00000000-0000-0000-0000-000000000002",
              email: "admin@example.com",
              phone_e164: "+919800000001",
              full_name: "Root Admin",
              account_type: "admin",
              status: "active",
              mfa_enabled: true,
              mfa_verified: false,
              admin_roles: ["super_admin"],
              permissions: ["platform.config"],
            },
          }),
        ),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const { unmount: uLogin } = render(<LoginPage />);
    fireEvent.click(screen.getByRole("radio", { name: /Customer \/ General User/i }));
    fireEvent.click(screen.getByRole("button", { name: /Continue to Sign In/i }));
    fireEvent.change(screen.getByLabelText("Email or mobile number"), {
      target: { value: "admin@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Vorksy#AdminPass2026!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/admin/mfa-verify?next=%2Fadmin");
    });
    uLogin();

    // Admin MFA challenge completion
    document.cookie = "vorksy_csrf_token=admin-csrf-456; path=/";
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify(
          makeTokenPayload({
            access_token: "mfa-verified-admin-jwt",
            mfa_required: false,
          }),
        ),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const { unmount: uMfa } = render(<AdminMfaVerifyPage />);
    fireEvent.change(screen.getByLabelText("Digit 1 of 6"), { target: { value: "445566" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify Authenticator Code" }));
    await waitFor(() => {
      expect(useAuthStore.getState().accessToken).toBe("mfa-verified-admin-jwt");
      expect(mockPush).toHaveBeenCalledWith("/admin");
    });
    uMfa();

    // Header Sign Out sends CSRF header and clears in-memory auth store
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Signed out successfully." }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    render(<Header role="client" />);
    fireEvent.click(screen.getByRole("button", { name: "Sign Out" }));
    await waitFor(() => {
      expect(useAuthStore.getState().accessToken).toBeNull();
      expect(mockPush).toHaveBeenCalledWith("/login");
    });
  });
});
