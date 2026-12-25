import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AdminLoginPage from "@/app/admin/login/page";
import LoginPage from "@/app/(auth)/login/page";
import RegisterPage from "@/app/(auth)/register/page";
import { useAuthStore } from "@/stores/use-auth-store";

const pushMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
  useSearchParams: () => new URLSearchParams(""),
}));

const firebaseMocks = vi.hoisted(() => ({
  isFirebaseConfigured: vi.fn(() => true),
  signInWithFirebaseEmail: vi.fn(),
  registerWithFirebaseEmail: vi.fn(),
  refreshCurrentFirebaseUserToken: vi.fn(),
  resendFirebaseVerificationEmail: vi.fn(),
  sendFirebasePasswordReset: vi.fn(),
  signInWithGooglePopup: vi.fn(),
  signInWithGitHubPopup: vi.fn(),
  signOutFirebase: vi.fn(),
}));

vi.mock("@/lib/firebase", async () => {
  const actual = await vi.importActual<typeof import("@/lib/firebase")>("@/lib/firebase");
  return {
    ...actual,
    isFirebaseConfigured: firebaseMocks.isFirebaseConfigured,
    signInWithFirebaseEmail: firebaseMocks.signInWithFirebaseEmail,
    registerWithFirebaseEmail: firebaseMocks.registerWithFirebaseEmail,
    refreshCurrentFirebaseUserToken: firebaseMocks.refreshCurrentFirebaseUserToken,
    resendFirebaseVerificationEmail: firebaseMocks.resendFirebaseVerificationEmail,
    sendFirebasePasswordReset: firebaseMocks.sendFirebasePasswordReset,
    signInWithGooglePopup: firebaseMocks.signInWithGooglePopup,
    signInWithGitHubPopup: firebaseMocks.signInWithGitHubPopup,
    signOutFirebase: firebaseMocks.signOutFirebase,
  };
});

describe("Firebase Authentication UI (Email, Google, GitHub & Admin Isolation)", () => {
  beforeEach(() => {
    pushMock.mockReset();
    refreshMock.mockReset();
    useAuthStore.getState().clearSession();
    firebaseMocks.isFirebaseConfigured.mockReturnValue(true);
    firebaseMocks.signInWithGooglePopup.mockReset();
    firebaseMocks.signInWithGitHubPopup.mockReset();
    firebaseMocks.registerWithFirebaseEmail.mockReset();
    firebaseMocks.refreshCurrentFirebaseUserToken.mockReset();
  });

  it("renders Google and GitHub Sign-In buttons for Customer portal and completes SSO onboarding", async () => {
    firebaseMocks.signInWithGooglePopup.mockResolvedValue({
      idToken: "fb-google-jwt-" + "a".repeat(25),
      uid: "fb-uid-1",
      email: "new.customer@gmail.com",
      emailVerified: true,
      displayName: "Riya Verma",
      provider: "google",
    });

    const fetchMock = vi
      .fn()
      // First call to /auth/firebase asks for onboarding role + terms
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "ONBOARDING_DETAILS_REQUIRED",
              message: "Select role to finish.",
            },
          }),
          { status: 422, headers: { "Content-Type": "application/json" } },
        ),
      )
      // Second call after completing onboarding issues VORKSY session
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            access_token: "vorksy-rs256-jwt",
            expires_in_seconds: 900,
            csrf_token: "csrf-123",
            mfa_required: false,
            user: {
              id: "u-cust-1",
              email: "new.customer@gmail.com",
              phone_e164: null,
              full_name: "Riya Verma",
              account_type: "client",
              status: "active",
              mfa_enabled: false,
              admin_roles: [],
              permissions: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(<LoginPage />);

    fireEvent.click(screen.getByText(/Customer \/ General User/i));
    fireEvent.click(screen.getByRole("button", { name: /Continue to Sign In/i }));

    const googleBtn = screen.getByTestId("google-signin-btn");
    const githubBtn = screen.getByTestId("github-signin-btn");
    expect(googleBtn).toBeInTheDocument();
    expect(githubBtn).toBeInTheDocument();

    fireEvent.click(googleBtn);

    await waitFor(() => {
      expect(screen.getByText(/Complete your VORKSY profile/i)).toBeInTheDocument();
    });

    // Accept terms & finish onboarding
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /Finish Sign Up/i }));

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/client");
    });
    expect(useAuthStore.getState().user?.account_type).toBe("client");
  });

  it("supports Firebase email registration verification and GitHub worker signup", async () => {
    firebaseMocks.registerWithFirebaseEmail.mockResolvedValue({
      idToken: "fb-email-tok-" + "b".repeat(25),
      uid: "fb-email-uid",
      email: "worker.it@example.com",
      emailVerified: false,
      displayName: "Dev Patel",
      provider: "firebase_email",
    });
    firebaseMocks.refreshCurrentFirebaseUserToken.mockResolvedValue({
      idToken: "fb-email-verified-" + "c".repeat(25),
      uid: "fb-email-uid",
      email: "worker.it@example.com",
      emailVerified: true,
      displayName: "Dev Patel",
      provider: "firebase_email",
    });

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: "vorksy-worker-jwt",
          expires_in_seconds: 900,
          csrf_token: "csrf-w",
          mfa_required: false,
          user: {
            id: "u-work-1",
            email: "worker.it@example.com",
            phone_e164: "+919876543210",
            full_name: "Dev Patel",
            account_type: "freelancer",
            worker_specialization: "it_solutions",
            status: "active",
            mfa_enabled: false,
            admin_roles: [],
            permissions: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<RegisterPage />);

    fireEvent.click(screen.getByText(/Worker \/ Freelancer/i));
    fireEvent.click(screen.getByText(/IT Professional Freelancer/i));
    fireEvent.click(
      screen.getByRole("button", { name: /Continue to Account Registration/i }),
    );

    expect(screen.getByTestId("github-signin-btn")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: "Dev Patel" } });
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: "worker.it@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Mobile number/i), { target: { value: "9876543210" } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "Vorksy#Strong2026!" },
    });
    fireEvent.change(screen.getByLabelText(/Confirm password/i), {
      target: { value: "Vorksy#Strong2026!" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));

    await waitFor(() => {
      expect(screen.getByText(/Verify your email address/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /I've Verified My Email/i }));

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/freelancer");
    });
  });

  it("never exposes social SSO buttons on dedicated /admin/login", () => {
    render(<AdminLoginPage />);
    expect(screen.getByText(/Administrator Sign In/i)).toBeInTheDocument();
    expect(screen.queryByTestId("google-signin-btn")).toBeNull();
    expect(screen.queryByTestId("github-signin-btn")).toBeNull();
  });
});
