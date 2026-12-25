"use client";

import { useRouter } from "next/navigation";
import * as React from "react";

import { AuthFormShell } from "@/components/auth/auth-form-shell";
import { LoginForm, type LoginSubmitPayload } from "@/components/auth/login-form";
import {
  RoleEntrySelector,
  type PortalAccountChoice,
} from "@/components/auth/role-entry-selector";
import { TermsAcknowledgement } from "@/components/auth/terms-acknowledgement";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError, apiRequest, getSafePostAuthRedirect } from "@/lib/apiclient";
import {
  FirebaseUiError,
  isFirebaseConfigured,
  resendFirebaseVerificationEmail,
  signInWithFirebaseEmail,
  signInWithGitHubPopup,
  signInWithGooglePopup,
} from "@/lib/firebase";
import {
  useAuthStore,
  type TokenResponsePayload,
  type WorkerSpecialization,
} from "@/stores/use-auth-store";

interface PendingFirebaseOnboarding {
  idToken: string;
  email: string;
  displayName: string | null;
}

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [needsEmailVerify, setNeedsEmailVerify] = React.useState(false);
  const [resendingVerify, setResendingVerify] = React.useState(false);
  const [pendingOnboarding, setPendingOnboarding] =
    React.useState<PendingFirebaseOnboarding | null>(null);
  const [onboardRole, setOnboardRole] = React.useState<PortalAccountChoice | null>(null);
  const [onboardSpec, setOnboardSpec] = React.useState<WorkerSpecialization | null>(null);
  const [onboardTerms, setOnboardTerms] = React.useState(false);
  const [onboardSubmitting, setOnboardSubmitting] = React.useState(false);

  const completeVorksySession = (result: TokenResponsePayload) => {
    useAuthStore.getState().setSession(result);
    const params = new URLSearchParams(window.location.search);
    const nextPath = getSafePostAuthRedirect(params.get("next"), result.user.account_type);
    if (result.mfa_required) {
      router.push(`/admin/mfa-verify?next=${encodeURIComponent(nextPath)}`);
      return;
    }
    toast({
      title: "Signed in",
      description: `Welcome back, ${result.user.full_name}.`,
      variant: "success",
    });
    router.push(nextPath);
    router.refresh();
  };

  const handleLogin = async (values: LoginSubmitPayload) => {
    setServerError(null);
    setNeedsEmailVerify(false);

    if (isFirebaseConfigured() && values.identifier.includes("@")) {
      try {
        const fb = await signInWithFirebaseEmail(values.identifier, values.password);
        if (!fb.emailVerified) {
          setNeedsEmailVerify(true);
          setServerError(
            "Verify your email address using the link sent to your inbox before signing in.",
          );
          return;
        }
        const result = await apiRequest<TokenResponsePayload>("/auth/firebase", {
          method: "POST",
          skipAuth: true,
          body: {
            id_token: fb.idToken,
            mode: "login",
            expected_account_type: values.expectedAccountType,
            expected_worker_specialization: values.expectedWorkerSpecialization,
          },
        });
        completeVorksySession(result);
        return;
      } catch (err) {
        if (
          err instanceof FirebaseUiError &&
          (err.code === "auth/user-not-found" || err.code === "auth/invalid-credential")
        ) {
          // Fall through cleanly to native password auth for pre-Firebase / legacy accounts
        } else if (err instanceof FirebaseUiError || err instanceof ApiClientError) {
          setServerError(err.message);
          return;
        } else {
          setServerError("Unable to sign in. Please try again.");
          return;
        }
      }
    }

    try {
      const result = await apiRequest<TokenResponsePayload>("/auth/login", {
        method: "POST",
        skipAuth: true,
        body: {
          identifier: values.identifier,
          password: values.password,
          expected_account_type: values.expectedAccountType,
          expected_worker_specialization: values.expectedWorkerSpecialization,
        },
      });
      completeVorksySession(result);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError("Unable to sign in. Please try again.");
      }
    }
  };

  const handleSocialAuth = async (
    provider: "google" | "github",
    portalContext: {
      expectedAccountType?: "client" | "freelancer" | "admin";
      expectedWorkerSpecialization?: WorkerSpecialization | null;
    },
  ) => {
    setServerError(null);
    setNeedsEmailVerify(false);
    try {
      const fb =
        provider === "google" ? await signInWithGooglePopup() : await signInWithGitHubPopup();
      if (!fb.emailVerified) {
        setNeedsEmailVerify(true);
        setServerError(
          "Your provider email is not verified. Verify it before signing into VORKSY.",
        );
        return;
      }
      try {
        const result = await apiRequest<TokenResponsePayload>("/auth/firebase", {
          method: "POST",
          skipAuth: true,
          body: {
            id_token: fb.idToken,
            mode: "login",
            expected_account_type: portalContext.expectedAccountType,
            expected_worker_specialization: portalContext.expectedWorkerSpecialization,
          },
        });
        completeVorksySession(result);
      } catch (err) {
        if (err instanceof ApiClientError && err.code === "ONBOARDING_DETAILS_REQUIRED") {
          setPendingOnboarding({
            idToken: fb.idToken,
            email: fb.email,
            displayName: fb.displayName,
          });
          setOnboardRole(portalContext.expectedAccountType ?? "client");
          setOnboardSpec(portalContext.expectedWorkerSpecialization ?? null);
          return;
        }
        throw err;
      }
    } catch (err) {
      if (err instanceof FirebaseUiError || err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError("Social sign-in failed. Please try again.");
      }
    }
  };

  const handleCompleteOnboarding = async () => {
    if (!pendingOnboarding) return;
    if (onboardRole !== "client" && onboardRole !== "freelancer") {
      setServerError("Select Customer or Worker to finish creating your account.");
      return;
    }
    if (onboardRole === "freelancer" && !onboardSpec) {
      setServerError("Select your worker specialization to continue.");
      return;
    }
    if (!onboardTerms) {
      setServerError("Accept the Terms of Service and Privacy Policy to continue.");
      return;
    }
    setServerError(null);
    setOnboardSubmitting(true);
    try {
      const result = await apiRequest<TokenResponsePayload>("/auth/firebase", {
        method: "POST",
        skipAuth: true,
        body: {
          id_token: pendingOnboarding.idToken,
          mode: "register",
          expected_account_type: onboardRole,
          expected_worker_specialization: onboardRole === "freelancer" ? onboardSpec : null,
          full_name: pendingOnboarding.displayName ?? undefined,
          accepted_terms: onboardTerms,
        },
      });
      setPendingOnboarding(null);
      completeVorksySession(result);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError("Unable to finalize account onboarding.");
      }
    } finally {
      setOnboardSubmitting(false);
    }
  };

  if (pendingOnboarding) {
    return (
      <AuthFormShell
        title="Complete your VORKSY profile"
        subtitle={`Signed in as ${pendingOnboarding.email}. Choose your workspace role to finish.`}
        serverError={serverError}
      >
        <RoleEntrySelector
          mode="register"
          selectedRole={onboardRole}
          selectedSpecialization={onboardSpec}
          onSelectRole={(role) => {
            if (role === "client" || role === "freelancer") {
              setOnboardRole(role);
            }
            if (role !== "freelancer") setOnboardSpec(null);
          }}
          onSelectSpecialization={setOnboardSpec}
          onContinue={() => undefined}
        />
        <TermsAcknowledgement checked={onboardTerms} onCheckedChange={setOnboardTerms} />
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="w-1/3"
            onClick={() => setPendingOnboarding(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="w-2/3"
            isLoading={onboardSubmitting}
            onClick={() => void handleCompleteOnboarding()}
          >
            Finish Sign Up
          </Button>
        </div>
      </AuthFormShell>
    );
  }

  return (
    <LoginForm
      onSubmitValues={handleLogin}
      onSocialAuth={handleSocialAuth}
      serverError={serverError}
      extraContent={
        needsEmailVerify ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            disabled={resendingVerify}
            onClick={async () => {
              setResendingVerify(true);
              try {
                await resendFirebaseVerificationEmail();
                toast({
                  title: "Verification email sent",
                  description: "Check your inbox and click the link before signing in.",
                });
              } finally {
                setResendingVerify(false);
              }
            }}
          >
            Resend Verification Email
          </Button>
        ) : null
      }
    />
  );
}
