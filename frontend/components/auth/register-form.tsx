"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { useForm, useWatch } from "react-hook-form";

import { AuthFormShell } from "@/components/auth/auth-form-shell";
import { PasswordStrengthMeter } from "@/components/auth/password-strength-meter";
import {
  PORTAL_ROLE_OPTIONS,
  RoleEntrySelector,
  WORKER_SPECIALIZATION_CARDS,
  type PortalAccountChoice,
} from "@/components/auth/role-entry-selector";
import { SocialAuthButtons } from "@/components/auth/social-auth-buttons";
import { TermsAcknowledgement } from "@/components/auth/terms-acknowledgement";
import { PasswordInput } from "@/components/forms/password-input";
import { PhoneInput } from "@/components/forms/phone-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registerSchema, type RegisterFormValues } from "@/lib/validation/auth";
import type { WorkerSpecialization } from "@/stores/use-auth-store";

export interface SocialRegisterContext {
  accountType: "client" | "freelancer";
  workerSpecialization: WorkerSpecialization | null;
  fullName: string;
  phone?: string;
  acceptedTerms: boolean;
}

export interface RegisterFormProps {
  defaultRole?: "client" | "freelancer";
  defaultSpecialization?: WorkerSpecialization | null;
  skipEntrySelector?: boolean;
  onSubmitValues: (values: RegisterFormValues) => Promise<void>;
  onSocialRegister?: (
    provider: "google" | "github",
    context: SocialRegisterContext,
  ) => Promise<void>;
  serverError?: string | null;
}

export function RegisterForm({
  defaultRole = "client",
  defaultSpecialization = null,
  skipEntrySelector = false,
  onSubmitValues,
  onSocialRegister,
  serverError,
}: RegisterFormProps) {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = React.useState<PortalAccountChoice | null>(
    skipEntrySelector ? defaultRole : null,
  );
  const [selectedSpec, setSelectedSpec] = React.useState<WorkerSpecialization | null>(
    defaultSpecialization,
  );
  const [step, setStep] = React.useState<"select" | "form">(
    skipEntrySelector ? "form" : "select",
  );

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      email: "",
      countryCode: "+91",
      phoneNumber: "",
      accountType: defaultRole,
      workerSpecialization: defaultSpecialization,
      password: "",
      confirmPassword: "",
      acceptedTerms: false,
    },
  });

  const fullName = useWatch({ control, name: "fullName" });
  const countryCode = useWatch({ control, name: "countryCode" });
  const phoneNumber = useWatch({ control, name: "phoneNumber" });
  const password = useWatch({ control, name: "password" });
  const accountType = useWatch({ control, name: "accountType" });
  const workerSpecialization = useWatch({ control, name: "workerSpecialization" });
  const acceptedTerms = useWatch({ control, name: "acceptedTerms" });

  if (step === "select") {
    return (
      <RoleEntrySelector
        mode="register"
        selectedRole={selectedRole}
        selectedSpecialization={selectedSpec}
        onSelectRole={(role) => {
          setSelectedRole(role);
          if (role === "client" || role === "freelancer") {
            setValue("accountType", role, { shouldValidate: true });
          }
          if (role !== "freelancer") {
            setSelectedSpec(null);
            setValue("workerSpecialization", null, { shouldValidate: true });
          }
        }}
        onSelectSpecialization={(spec) => {
          setSelectedSpec(spec);
          setValue("workerSpecialization", spec, { shouldValidate: true });
        }}
        onContinue={() => setStep("form")}
        onAdminPortalClick={() => router.push("/admin/login")}
      />
    );
  }

  const activeRoleMeta = PORTAL_ROLE_OPTIONS.find((r) => r.value === accountType);
  const activeSpecMeta = WORKER_SPECIALIZATION_CARDS.find((s) => s.value === workerSpecialization);

  return (
    <AuthFormShell
      title="Create your VORKSY account"
      subtitle="Start hiring verified specialists or offering services in your specialization."
      serverError={serverError}
    >
      <form onSubmit={handleSubmit(onSubmitValues)} className="space-y-4" noValidate>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-primary/15 bg-spatial-navy/45/70 px-3.5 py-2.5 text-xs">
          <div className="space-y-0.5">
            <p className="font-semibold text-brand-primary">
              {activeRoleMeta?.title ?? "Customer / General User"}
            </p>
            {accountType === "freelancer" && activeSpecMeta ? (
              <p className="text-[11px] font-medium text-brand-teal">
                Specialization: {activeSpecMeta.title}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setStep("select")}
            className="font-medium text-brand-teal hover:underline"
          >
            Change selection
          </button>
        </div>
        {errors.workerSpecialization ? (
          <p role="alert" className="text-xs text-destructive">
            {errors.workerSpecialization.message}
          </p>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="fullName">Full name</Label>
          <Input
            id="fullName"
            autoComplete="name"
            placeholder="Aarav Sharma"
            hasError={Boolean(errors.fullName)}
            {...register("fullName")}
          />
          {errors.fullName ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.fullName.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="aarav@example.com"
            hasError={Boolean(errors.email)}
            {...register("email")}
          />
          {errors.email ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="phone-input">Mobile number</Label>
          <PhoneInput
            id="phone-input"
            countryCode={countryCode}
            phoneNumber={phoneNumber}
            hasError={Boolean(errors.phoneNumber || errors.countryCode)}
            onCountryCodeChange={(val) => setValue("countryCode", val, { shouldValidate: true })}
            onPhoneNumberChange={(val) => setValue("phoneNumber", val, { shouldValidate: true })}
          />
          {errors.phoneNumber ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.phoneNumber.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            hasError={Boolean(errors.password)}
            {...register("password")}
          />
          <PasswordStrengthMeter password={password} />
          {errors.password ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">Confirm password</Label>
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

        <TermsAcknowledgement
          checked={acceptedTerms}
          onCheckedChange={(checked) =>
            setValue("acceptedTerms", checked, { shouldValidate: true })
          }
          error={errors.acceptedTerms?.message}
        />

        <Button type="submit" className="w-full" isLoading={isSubmitting}>
          Create Account
        </Button>
      </form>

      {onSocialRegister ? (
        <SocialAuthButtons
          actionLabel="Continue"
          disabled={isSubmitting}
          onProviderClick={(provider) =>
            onSocialRegister(provider, {
              accountType,
              workerSpecialization:
                accountType === "freelancer" ? (workerSpecialization ?? null) : null,
              fullName,
              phone: phoneNumber ? `${countryCode}${phoneNumber}` : undefined,
              acceptedTerms,
            })
          }
        />
      ) : null}

      <p className="text-center text-xs text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-brand-teal hover:underline">
          Sign in
        </Link>
      </p>
    </AuthFormShell>
  );
}
