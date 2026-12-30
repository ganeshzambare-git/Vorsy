"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { AuthFormShell } from "@/components/auth/auth-form-shell";
import { OtpInput } from "@/components/forms/otp-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiClientError, apiRequest, rehydrateSession } from "@/lib/apiclient";
import { sanitizeRedirectPath } from "@/lib/auth";
import { adminMfaRecoverySchema, adminMfaTotpSchema } from "@/lib/validation/auth";
import { useAuthStore, type TokenResponsePayload } from "@/stores/use-auth-store";

function AdminMfaVerifyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = React.useState<"totp" | "recovery">("totp");
  const [totpCode, setTotpCode] = React.useState("");
  const [recoveryCode, setRecoveryCode] = React.useState("");
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    void rehydrateSession();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    if (mode === "totp") {
      const parsed = adminMfaTotpSchema.safeParse({ code: totpCode });
      if (!parsed.success) {
        setFieldError(parsed.error.issues[0]?.message ?? "Enter the 6-digit TOTP code.");
        return;
      }
      setFieldError(null);
      setSubmitting(true);
      try {
        const result = await apiRequest<TokenResponsePayload>("/auth/admin/mfa/challenge", {
          method: "POST",
          body: { code: parsed.data.code },
        });
        useAuthStore.getState().setSession(result);
        const target = sanitizeRedirectPath(searchParams.get("next"), "/admin");
        router.push(target);
        router.refresh();
      } catch (err) {
        if (err instanceof ApiClientError) {
          setServerError(err.message);
        } else {
          setServerError("Unable to verify authenticator code. Please try again.");
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const parsed = adminMfaRecoverySchema.safeParse({ recoveryCode });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "Enter a valid recovery code.");
      return;
    }
    setFieldError(null);
    setSubmitting(true);
    try {
      const result = await apiRequest<TokenResponsePayload>("/auth/admin/mfa/recovery", {
        method: "POST",
        body: { recovery_code: parsed.data.recoveryCode },
      });
      useAuthStore.getState().setSession(result);
      const target = sanitizeRedirectPath(searchParams.get("next"), "/admin");
      router.push(target);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError("Unable to verify recovery code. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-spatial-navy/45 px-4 py-12">
      <Link
        href="/"
        className="mb-6 flex items-center gap-2 font-heading text-2xl font-bold text-brand-primary"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-brand-primary text-brand-accent">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <span>VORKSY Admin MFA</span>
      </Link>

      <div className="w-full max-w-md rounded-lg border border-border glass-panel-3d p-6 shadow-sm sm:p-8">
        <AuthFormShell
          title="Administrator Verification"
          subtitle="Complete 2-step authenticator verification or enter a single-use recovery code."
          serverError={serverError}
        >
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === "totp" ? (
              <div className="space-y-2">
                <Label>6-digit authenticator code (TOTP)</Label>
                <OtpInput
                  value={totpCode}
                  onChange={setTotpCode}
                  hasError={Boolean(fieldError)}
                  disabled={submitting}
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="recoveryCode">Single-use recovery code</Label>
                <Input
                  id="recoveryCode"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  placeholder="ABCD-EFGH"
                  hasError={Boolean(fieldError)}
                  className="font-mono uppercase"
                />
              </div>
            )}

            {fieldError ? (
              <p role="alert" className="text-xs text-destructive">
                {fieldError}
              </p>
            ) : null}

            <Button type="submit" className="w-full" isLoading={submitting}>
              {mode === "totp" ? "Verify Authenticator Code" : "Use Recovery Code"}
            </Button>

            <button
              type="button"
              onClick={() => {
                setFieldError(null);
                setServerError(null);
                setMode((prev) => (prev === "totp" ? "recovery" : "totp"));
              }}
              className="w-full text-center text-xs font-medium text-brand-teal hover:underline"
            >
              {mode === "totp"
                ? "Use a backup recovery code instead"
                : "Use authenticator app (TOTP) instead"}
            </button>
          </form>
        </AuthFormShell>
      </div>
    </div>
  );
}

export default function AdminMfaVerifyPage() {
  return (
    <React.Suspense fallback={<div className="text-sm text-muted-foreground">Loading...</div>}>
      <AdminMfaVerifyContent />
    </React.Suspense>
  );
}
