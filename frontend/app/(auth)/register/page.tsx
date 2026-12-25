"use client";

import { useRouter } from "next/navigation";
import * as React from "react";

import { AuthFormShell } from "@/components/auth/auth-form-shell";
import { RegisterForm, type SocialRegisterContext } from "@/components/auth/register-form";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError, apiRequest, getSafePostAuthRedirect } from "@/lib/apiclient";
import {
  FirebaseUiError,
  isFirebaseConfigured,
  refreshCurrentFirebaseUserToken,
  registerWithFirebaseEmail,
  resendFirebaseVerificationEmail,
  signInWithGitHubPopup,
  signInWithGooglePopup,
} from "@/lib/firebase";
import type { RegisterFormValues } from "@/lib/validation/auth";
import { useAuthStore, type TokenResponsePayload } from "@/stores/use-auth-store";

interface RegisterApiResponse {
  user_id: string;
  account_type: "client" | "freelancer";
  status: string;
  verification_channel: string;
  message: string;
}

interface PendingEmailVerifyState {
  email: string;
  fullName: string;
  phone: string;
  accountType: "client" | "freelancer";
  workerSpecialization: "electrical" | "media_production" | "it_solutions" | null;
  acceptedTerms: boolean;
}

export default function RegisterPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [pendingEmailVerify, setPendingEmailVerify] =
    React.useState<PendingEmailVerifyState | null>(null);
  const [verifyingEmail, setVerifyingEmail] = React.useState(false);

  const completeSession = (result: TokenResponsePayload) => {
    useAuthStore.getState().setSession(result);
    toast({
      title: "Welcome to VORKSY",
      description: `Account activated for ${result.user.full_name}.`,
      variant: "success",
    });
    const dest = getSafePostAuthRedirect(null, result.user.account_type);
    router.push(dest);
    router.refresh();
  };

  const handleRegister = async (values: RegisterFormValues) => {
    setServerError(null);
    const phone = `${values.countryCode}${values.phoneNumber}`;

    if (isFirebaseConfigured()) {
      try {
        await registerWithFirebaseEmail(values.email, values.password, values.fullName);
        setPendingEmailVerify({
          email: values.email,
          fullName: values.fullName,
          phone,
          accountType: values.accountType,
          workerSpecialization:
            values.accountType === "freelancer" ? values.workerSpecialization ?? null : null,
          acceptedTerms: values.acceptedTerms,
        });
        return;
      } catch (err) {
        if (err instanceof FirebaseUiError) {
          setServerError(err.message);
        } else {
          setServerError("Unable to complete Firebase registration. Please try again.");
        }
        return;
      }
    }

    try {
      await apiRequest<RegisterApiResponse>("/auth/register", {
        method: "POST",
        skipAuth: true,
        body: {
          full_name: values.fullName,
          email: values.email,
          phone,
          password: values.password,
          confirm_password: values.confirmPassword,
          account_type: values.accountType,
          worker_specialization:
            values.accountType === "freelancer" ? values.workerSpecialization ?? null : null,
          accepted_terms: values.acceptedTerms,
        },
      });
      router.push(`/verify-otp?identifier=${encodeURIComponent(phone)}&purpose=phone_verify`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError("Unable to complete registration. Please try again.");
      }
    }
  };

  const handleConfirmEmailVerified = async () => {
    if (!pendingEmailVerify) return;
    setServerError(null);
    setVerifyingEmail(true);
    try {
      const refreshed = await refreshCurrentFirebaseUserToken();
      if (!refreshed || !refreshed.emailVerified) {
        setServerError("Email is not verified yet. Open the verification email link first.");
        return;
      }
      const result = await apiRequest<TokenResponsePayload>("/auth/firebase", {
        method: "POST",
        skipAuth: true,
        body: {
          id_token: refreshed.idToken,
          mode: "register",
          expected_account_type: pendingEmailVerify.accountType,
          expected_worker_specialization: pendingEmailVerify.workerSpecialization,
          full_name: pendingEmailVerify.fullName,
          phone: pendingEmailVerify.phone,
          accepted_terms: pendingEmailVerify.acceptedTerms,
        },
      });
      completeSession(result);
    } catch (err) {
      if (err instanceof ApiClientError || err instanceof FirebaseUiError) {
        setServerError(err.message);
      } else {
        setServerError("Could not complete verification. Please try again.");
      }
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleSocialRegister = async (
    provider: "google" | "github",
    context: SocialRegisterContext,
  ) => {
    setServerError(null);
    if (!context.acceptedTerms) {
      setServerError("Please accept the Terms of Service and Privacy Policy before continuing.");
      return;
    }
    if (context.accountType === "freelancer" && !context.workerSpecialization) {
      setServerError("Select your worker specialization before signing up.");
      return;
    }
    try {
      const fb =
        provider === "google" ? await signInWithGooglePopup() : await signInWithGitHubPopup();
      if (!fb.emailVerified) {
        setServerError("Verify your email address with your provider before continuing.");
        return;
      }
      const result = await apiRequest<TokenResponsePayload>("/auth/firebase", {
        method: "POST",
        skipAuth: true,
        body: {
          id_token: fb.idToken,
          mode: "register",
          expected_account_type: context.accountType,
          expected_worker_specialization:
            context.accountType === "freelancer" ? context.workerSpecialization : null,
          full_name: context.fullName.trim() || fb.displayName || undefined,
          phone: context.phone,
          accepted_terms: context.acceptedTerms,
        },
      });
      completeSession(result);
    } catch (err) {
      if (err instanceof FirebaseUiError || err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError("Social registration failed. Please try again.");
      }
    }
  };

  if (pendingEmailVerify) {
    return (
      <AuthFormShell
        title="Verify your email address"
        subtitle={`We sent a Firebase verification link to ${pendingEmailVerify.email}.`}
        serverError={serverError}
      >
        <div className="space-y-3">
          <Button
            type="button"
            className="w-full"
            isLoading={verifyingEmail}
            onClick={() => void handleConfirmEmailVerified()}
          >
            I&apos;ve Verified My Email — Continue
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={async () => {
              await resendFirebaseVerificationEmail();
              toast({
                title: "Verification link resent",
                description: `Check ${pendingEmailVerify.email} (and spam folder).`,
              });
            }}
          >
            Resend Verification Email
          </Button>
        </div>
      </AuthFormShell>
    );
  }

  return (
    <RegisterForm
      onSubmitValues={handleRegister}
      onSocialRegister={handleSocialRegister}
      serverError={serverError}
    />
  );
}
