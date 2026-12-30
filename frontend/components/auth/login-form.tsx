"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { useForm } from "react-hook-form";

import { AuthFormShell } from "@/components/auth/auth-form-shell";
import {
  PORTAL_ROLE_OPTIONS,
  RoleEntrySelector,
  WORKER_SPECIALIZATION_CARDS,
  type PortalAccountChoice,
} from "@/components/auth/role-entry-selector";
import { SocialAuthButtons } from "@/components/auth/social-auth-buttons";
import { PasswordInput } from "@/components/forms/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginSchema, type LoginFormValues } from "@/lib/validation/auth";
import type { WorkerSpecialization } from "@/stores/use-auth-store";

export interface LoginSubmitPayload extends LoginFormValues {
  expectedAccountType?: "client" | "freelancer" | "admin";
  expectedWorkerSpecialization?: WorkerSpecialization | null;
}

export interface LoginFormProps {
  onSubmitValues: (values: LoginSubmitPayload) => Promise<void>;
  onSocialAuth?: (
    provider: "google" | "github",
    portalContext: {
      expectedAccountType?: "client" | "freelancer" | "admin";
      expectedWorkerSpecialization?: WorkerSpecialization | null;
    },
  ) => Promise<void>;
  serverError?: string | null;
  initialPortal?: PortalAccountChoice | null;
  initialSpecialization?: WorkerSpecialization | null;
  adminOnlyMode?: boolean;
  extraContent?: React.ReactNode;
}

export function LoginForm({
  onSubmitValues,
  onSocialAuth,
  serverError,
  initialPortal = null,
  initialSpecialization = null,
  adminOnlyMode = false,
  extraContent,
}: LoginFormProps) {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = React.useState<PortalAccountChoice | null>(
    adminOnlyMode ? "admin" : initialPortal,
  );
  const [selectedSpec, setSelectedSpec] = React.useState<WorkerSpecialization | null>(
    initialSpecialization,
  );
  const [step, setStep] = React.useState<"select" | "credentials">(
    adminOnlyMode ||
      initialPortal === "client" ||
      (initialPortal === "freelancer" && initialSpecialization)
      ? "credentials"
      : "select",
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identifier: "",
      password: "",
    },
  });

  if (step === "select" && !adminOnlyMode) {
    return (
      <RoleEntrySelector
        mode="login"
        selectedRole={selectedRole}
        selectedSpecialization={selectedSpec}
        onSelectRole={setSelectedRole}
        onSelectSpecialization={setSelectedSpec}
        onContinue={() => setStep("credentials")}
        onAdminPortalClick={() => router.push("/admin/login")}
      />
    );
  }

  const activeRoleMeta = PORTAL_ROLE_OPTIONS.find((r) => r.value === selectedRole);
  const activeSpecMeta = WORKER_SPECIALIZATION_CARDS.find((s) => s.value === selectedSpec);

  const handleCredentialsSubmit = async (values: LoginFormValues) => {
    await onSubmitValues({
      ...values,
      expectedAccountType: selectedRole ?? undefined,
      expectedWorkerSpecialization: selectedRole === "freelancer" ? selectedSpec : null,
    });
  };

  return (
    <AuthFormShell
      title={adminOnlyMode ? "Administrator Sign In" : "Sign in to VORKSY"}
      subtitle={
        adminOnlyMode
          ? "Hardware/TOTP MFA is required after credential verification."
          : "Use your registered email address or mobile number (+91)."
      }
      serverError={serverError}
    >
      {!adminOnlyMode && activeRoleMeta ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-primary/15 bg-spatial-navy/45/70 px-3.5 py-2.5 text-xs">
          <div className="space-y-0.5">
            <p className="font-semibold text-brand-primary">{activeRoleMeta.title}</p>
            {activeSpecMeta ? (
              <p className="text-[11px] font-medium text-brand-teal">{activeSpecMeta.title}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setStep("select")}
            className="font-medium text-brand-teal hover:underline"
          >
            Change type
          </button>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(handleCredentialsSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="identifier">Email or mobile number</Label>
          <Input
            id="identifier"
            type="text"
            autoComplete="username"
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

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link
              href="/forgotpassword"
              className="text-xs font-medium text-brand-teal hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            hasError={Boolean(errors.password)}
            {...register("password")}
          />
          {errors.password ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        <Button type="submit" className="w-full" isLoading={isSubmitting}>
          Sign In
        </Button>
      </form>

      {!adminOnlyMode && onSocialAuth ? (
        <SocialAuthButtons
          actionLabel="Continue"
          disabled={isSubmitting}
          onProviderClick={(provider) =>
            onSocialAuth(provider, {
              expectedAccountType: selectedRole ?? undefined,
              expectedWorkerSpecialization: selectedRole === "freelancer" ? selectedSpec : null,
            })
          }
        />
      ) : null}

      {extraContent}

      <p className="text-center text-xs text-muted-foreground">
        New to VORKSY?{" "}
        <Link href="/register" className="font-medium text-brand-teal hover:underline">
          Create an account
        </Link>
      </p>
    </AuthFormShell>
  );
}
