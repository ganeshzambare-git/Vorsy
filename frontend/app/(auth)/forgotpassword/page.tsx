"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import * as React from "react";
import { useForm } from "react-hook-form";

import { AuthFormShell } from "@/components/auth/auth-form-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiClientError, apiRequest } from "@/lib/apiclient";
import { isFirebaseConfigured, sendFirebasePasswordReset } from "@/lib/firebase";
import { forgotPasswordSchema, type ForgotPasswordFormValues } from "@/lib/validation/auth";

export default function ForgotPasswordPage() {
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [submittedMsg, setSubmittedMsg] = React.useState<string | null>(null);
  const [submittedIdentifier, setSubmittedIdentifier] = React.useState<string>("");
  const [usedFirebaseReset, setUsedFirebaseReset] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { identifier: "" },
  });

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setServerError(null);
    setSubmittedMsg(null);
    setUsedFirebaseReset(false);
    try {
      if (isFirebaseConfigured() && values.identifier.includes("@")) {
        await sendFirebasePasswordReset(values.identifier);
        setUsedFirebaseReset(true);
        setSubmittedIdentifier(values.identifier);
        setSubmittedMsg(
          "If a Firebase account exists for that email, a password reset link has been sent.",
        );
        return;
      }
      const response = await apiRequest<{ message: string }>("/auth/forgot-password", {
        method: "POST",
        skipAuth: true,
        body: { identifier: values.identifier },
      });
      setSubmittedIdentifier(values.identifier);
      setSubmittedMsg(response.message);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 429) {
        setServerError(err.message);
      } else {
        setServerError("Unable to process password recovery right now. Please try again later.");
      }
    }
  };

  return (
    <AuthFormShell
      title="Reset your password"
      subtitle="Enter your registered email or mobile number to receive a recovery OTP."
      serverError={serverError}
      serverSuccess={submittedMsg}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="identifier">Email or mobile number</Label>
          <Input
            id="identifier"
            placeholder="name@example.com or +919876543210"
            hasError={Boolean(errors.identifier)}
            {...register("identifier")}
          />
          {errors.identifier ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.identifier.message}
            </p>
          ) : null}
        </div>

        <Button type="submit" className="w-full" isLoading={isSubmitting}>
          Send Recovery Code
        </Button>
      </form>

      {submittedMsg && !usedFirebaseReset ? (
        <Button asChild variant="outline" className="w-full">
          <Link href={`/reset-password?identifier=${encodeURIComponent(submittedIdentifier)}`}>
            Continue to Reset Password
          </Link>
        </Button>
      ) : null}

      <p className="text-center text-xs text-muted-foreground">
        Remembered your password?{" "}
        <Link href="/login" className="font-medium text-brand-teal hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthFormShell>
  );
}
