"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as React from "react";

import { AuthFormShell } from "@/components/auth/auth-form-shell";
import { ResendOtpControl } from "@/components/auth/resend-otp-control";
import { OtpInput } from "@/components/forms/otp-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiClientError, apiRequest } from "@/lib/apiclient";
import { otpSchema } from "@/lib/validation/auth";

interface AuthMessageResponse {
  message: string;
}

function VerifyOtpContent() {
  const searchParams = useSearchParams();
  const [identifier, setIdentifier] = React.useState(
    () => searchParams.get("identifier") ?? "",
  );
  const purpose = searchParams.get("purpose") ?? "phone_verify";
  const [code, setCode] = React.useState("");
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [serverSuccess, setServerSuccess] = React.useState<string | null>(null);
  const [verified, setVerified] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [resending, setResending] = React.useState(false);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setServerSuccess(null);

    if (!identifier.trim()) {
      setFieldError("Enter the mobile number or email associated with this code.");
      return;
    }
    const parsed = otpSchema.safeParse({ code });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "Enter the 6-digit OTP.");
      return;
    }
    setFieldError(null);
    setSubmitting(true);
    try {
      const response = await apiRequest<AuthMessageResponse>("/auth/verify-otp", {
        method: "POST",
        skipAuth: true,
        body: {
          identifier: identifier.trim(),
          purpose,
          code: parsed.data.code,
        },
      });
      setVerified(true);
      setServerSuccess(response.message);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError("Verification failed. Please check your code and try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async (): Promise<boolean> => {
    setServerError(null);
    setServerSuccess(null);

    const trimmed = identifier.trim();
    if (!trimmed) {
      setFieldError("Enter the mobile number or email before resending a code.");
      return false;
    }

    setFieldError(null);
    setResending(true);
    try {
      const channel = trimmed.includes("@") ? "email" : "sms";
      const response = await apiRequest<AuthMessageResponse>("/auth/send-otp", {
        method: "POST",
        skipAuth: true,
        body: {
          identifier: trimmed,
          channel,
          purpose,
        },
      });
      setServerSuccess(response.message);
      return true;
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError("Unable to resend verification code right now.");
      }
      return false;
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthFormShell
      title="Verify your OTP"
      subtitle="Enter the 6-digit verification code. Codes expire after 5 minutes."
      serverError={serverError}
      serverSuccess={serverSuccess}
    >
      <form onSubmit={handleVerify} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="otp-identifier">Mobile number or email</Label>
          <Input
            id="otp-identifier"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="+919876543210"
          />
        </div>

        <div className="space-y-2">
          <Label>6-digit verification code</Label>
          <OtpInput
            value={code}
            onChange={setCode}
            hasError={Boolean(fieldError)}
            disabled={submitting || verified}
          />
          {fieldError ? (
            <p role="alert" className="text-xs text-destructive">
              {fieldError}
            </p>
          ) : null}
        </div>

        {!verified ? (
          <>
            <ResendOtpControl initialSeconds={60} isResending={resending} onResend={handleResend} />
            <Button type="submit" className="w-full" isLoading={submitting}>
              Verify Code
            </Button>
          </>
        ) : (
          <Button asChild className="w-full">
            <Link href="/login">Continue to Sign In</Link>
          </Button>
        )}
      </form>
    </AuthFormShell>
  );
}

export default function VerifyOtpPage() {
  return (
    <React.Suspense fallback={<div className="text-sm text-muted-foreground">Loading...</div>}>
      <VerifyOtpContent />
    </React.Suspense>
  );
}
