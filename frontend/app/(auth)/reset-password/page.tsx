"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as React from "react";
import { useForm, useWatch } from "react-hook-form";

import { AuthFormShell } from "@/components/auth/auth-form-shell";
import { PasswordStrengthMeter } from "@/components/auth/password-strength-meter";
import { OtpInput } from "@/components/forms/otp-input";
import { PasswordInput } from "@/components/forms/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiClientError, apiRequest } from "@/lib/apiclient";
import { resetPasswordSchema, type ResetPasswordFormValues } from "@/lib/validation/auth";

export default function ResetPasswordPage() {
  return (
    <React.Suspense fallback={<div className="text-sm text-muted-foreground">Loading...</div>}>
      <ResetPasswordContent />
    </React.Suspense>
  );
}

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [serverSuccess, setServerSuccess] = React.useState<string | null>(null);
  const [completed, setCompleted] = React.useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      identifier: searchParams.get("identifier") ?? "",
      code: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const code = useWatch({ control, name: "code" });
  const newPassword = useWatch({ control, name: "newPassword" });

  const onSubmit = async (values: ResetPasswordFormValues) => {
    setServerError(null);
    setServerSuccess(null);
    try {
      const response = await apiRequest<{ message: string }>("/auth/reset-password", {
        method: "POST",
        skipAuth: true,
        body: {
          identifier: values.identifier,
          code: values.code,
          new_password: values.newPassword,
          confirm_password: values.confirmPassword,
        },
      });
      setCompleted(true);
      setServerSuccess(response.message);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError("Unable to reset password. Please verify your recovery OTP and try again.");
      }
    }
  };

  return (
    <AuthFormShell
      title="Choose a new password"
      subtitle="Enter the 6-digit recovery OTP and a strong password not used in your last 5 passwords."
      serverError={serverError}
      serverSuccess={serverSuccess}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="identifier">Email or mobile number</Label>
          <Input
            id="identifier"
            hasError={Boolean(errors.identifier)}
            {...register("identifier")}
          />
          {errors.identifier ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.identifier.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label>6-digit recovery OTP</Label>
          <OtpInput
            value={code}
            onChange={(val) => setValue("code", val, { shouldValidate: true })}
            hasError={Boolean(errors.code)}
            disabled={isSubmitting || completed}
          />
          {errors.code ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.code.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="newPassword">New password</Label>
          <PasswordInput
            id="newPassword"
            autoComplete="new-password"
            hasError={Boolean(errors.newPassword)}
            {...register("newPassword")}
          />
          <PasswordStrengthMeter password={newPassword} />
          {errors.newPassword ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.newPassword.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">Confirm new password</Label>
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            hasError={Boolean(errors.confirmPassword)}
            {...register("confirmPassword")}
          />
          {errors.confirmPassword ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.confirmPassword.message}
            </p>
          ) : null}
        </div>

        {completed ? (
          <Button asChild className="w-full">
            <Link href="/login">Go to Sign In</Link>
          </Button>
        ) : (
          <Button type="submit" className="w-full" isLoading={isSubmitting}>
            Reset Password
          </Button>
        )}
      </form>

      <p className="text-center text-xs text-muted-foreground">
        <Link href="/login" className="font-medium text-brand-teal hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthFormShell>
  );
}
