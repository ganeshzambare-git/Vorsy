"use client";

import { ArrowRight, Briefcase, Camera, Code2, ShieldCheck, UserCheck, Zap } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import type { WorkerSpecialization } from "@/stores/use-auth-store";
import { cn } from "@/lib/utils";

export type PortalAccountChoice = "client" | "freelancer" | "admin";

export interface RoleOptionMeta {
  value: PortalAccountChoice;
  title: string;
  badge: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

export interface SpecializationMeta {
  value: WorkerSpecialization;
  title: string;
  shortLabel: string;
  highlights: string[];
  icon: React.ComponentType<{ className?: string }>;
}

export const PORTAL_ROLE_OPTIONS: readonly RoleOptionMeta[] = [
  {
    value: "client",
    title: "Customer / General User",
    badge: "Hire & Submit",
    description:
      "I want to discover services, submit projects, connect with professionals, and manage my service requests.",
    icon: UserCheck,
  },
  {
    value: "freelancer",
    title: "Worker / Freelancer",
    badge: "Offer Services",
    description:
      "I am a professional who wants to offer services, receive suitable project opportunities, and manage my assigned work.",
    icon: Briefcase,
  },
  {
    value: "admin",
    title: "Administrator",
    badge: "Governance & Ops",
    description:
      "Platform administration for moderation, RBAC, compliance, dispute governance, and financial controls.",
    icon: ShieldCheck,
  },
];

export const WORKER_SPECIALIZATION_CARDS: readonly SpecializationMeta[] = [
  {
    value: "electrical",
    title: "Electrical Freelancer",
    shortLabel: "Electrical Services",
    highlights: [
      "Residential electrical works",
      "Commercial electrical installations",
      "Industrial electrical installations",
      "Electrical installation and maintenance",
      "Electrical project opportunities",
    ],
    icon: Zap,
  },
  {
    value: "media_production",
    title: "Video Editing / Media Production Freelancer",
    shortLabel: "Media Production",
    highlights: [
      "Video editing",
      "Advertising and promotional videos",
      "Photography & event coverage",
      "Reels and short-form content",
      "Post-production services",
    ],
    icon: Camera,
  },
  {
    value: "it_solutions",
    title: "IT Professional Freelancer",
    shortLabel: "IT Solutions",
    highlights: [
      "Website & landing page development",
      "CRM & ERP solutions",
      "Enterprise applications",
      "Custom software development",
      "Branding and logo design",
    ],
    icon: Code2,
  },
];

export interface RoleEntrySelectorProps {
  mode: "login" | "register";
  selectedRole: PortalAccountChoice | null;
  selectedSpecialization: WorkerSpecialization | null;
  onSelectRole: (role: PortalAccountChoice) => void;
  onSelectSpecialization: (spec: WorkerSpecialization | null) => void;
  onContinue: () => void;
  onAdminPortalClick?: () => void;
}

export function RoleEntrySelector({
  mode,
  selectedRole,
  selectedSpecialization,
  onSelectRole,
  onSelectSpecialization,
  onContinue,
  onAdminPortalClick,
}: RoleEntrySelectorProps) {
  const canProceed =
    selectedRole === "client" ||
    (selectedRole === "freelancer" && selectedSpecialization !== null);

  return (
    <div className="space-y-6">
      <div className="text-center">
        <span className="inline-flex items-center rounded-full border border-brand-cyan/40 bg-brand-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-brand-primary">
          Role-Based Access
        </span>
        <h1 className="mt-3 font-heading text-2xl font-bold text-brand-primary">
          How would you like to access VORKSY?
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "register"
            ? "Select your account type to configure your dedicated VORKSY workspace."
            : "Select your account type to continue to your role-verified sign-in portal."}
        </p>
      </div>

      <div className="grid gap-3" role="radiogroup" aria-label="Account Type Selection">
        {PORTAL_ROLE_OPTIONS.map((option) => {
          const Icon = option.icon;
          const active = selectedRole === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                onSelectRole(option.value);
                if (option.value !== "freelancer") {
                  onSelectSpecialization(null);
                }
              }}
              className={cn(
                "w-full rounded-xl border p-4 text-left transition-all",
                active
                  ? "border-brand-teal bg-brand-unlocked/60 ring-2 ring-brand-teal/20"
                  : "border-border bg-card hover:border-brand-primary/40 hover:bg-spatial-navy/45/60",
              )}
            >
              <div className="flex items-start gap-3">
                <div
                  className={cn(
                    "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                    active
                      ? "bg-brand-primary text-brand-cyan"
                      : "bg-spatial-navy/45 text-brand-primary",
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-heading text-sm font-bold text-brand-primary">
                      {option.title}
                    </span>
                    <span className="rounded-full bg-brand-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-primary">
                      {option.badge}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {option.description}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {selectedRole === "freelancer" ? (
        <div className="space-y-3 rounded-xl border border-brand-primary/15 bg-spatial-navy/45/60 p-4">
          <div>
            <h2 className="font-heading text-sm font-bold text-brand-primary">
              Select your Worker Specialization
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Your specialization is bound to your account and determines which service projects you
              can access.
            </p>
          </div>
          <div className="grid gap-2.5" role="radiogroup" aria-label="Worker Specialization">
            {WORKER_SPECIALIZATION_CARDS.map((card) => {
              const Icon = card.icon;
              const active = selectedSpecialization === card.value;
              return (
                <button
                  key={card.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onSelectSpecialization(card.value)}
                  className={cn(
                    "w-full rounded-lg border p-3 text-left transition-all",
                    active
                      ? "border-brand-teal glass-panel-3d ring-2 ring-brand-teal/25"
                      : "border-border glass-panel-3d/80 hover:border-brand-primary/35",
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <div
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
                        active ? "bg-brand-teal text-white" : "bg-spatial-navy/45 text-brand-primary",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-heading text-xs font-bold text-brand-primary">
                        {card.title}
                      </p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {card.highlights.join(" • ")}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {selectedRole === "admin" ? (
        <div className="space-y-3 rounded-xl border border-brand-primary/20 bg-brand-primary/5 p-4 text-xs text-brand-secondary">
          <p className="font-semibold text-brand-primary">
            Administrator access requires provisioned RBAC & Hardware/TOTP MFA.
          </p>
          {mode === "register" ? (
            <p className="text-muted-foreground">
              Administrator accounts cannot be self-registered publicly. Sign in via the dedicated
              Administrator portal if you already hold provisioned credentials.
            </p>
          ) : null}
          {onAdminPortalClick ? (
            <Button type="button" className="w-full" onClick={onAdminPortalClick}>
              Continue to Admin Sign In
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          ) : null}
        </div>
      ) : null}

      {selectedRole !== "admin" ? (
        <Button
          type="button"
          className="w-full"
          disabled={!canProceed}
          onClick={onContinue}
        >
          {mode === "register" ? "Continue to Account Registration" : "Continue to Sign In"}
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      ) : null}
    </div>
  );
}
