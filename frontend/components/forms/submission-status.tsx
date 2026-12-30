import Link from "next/link";
import { AlertTriangle, CheckCircle2, Lock, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";

export type SubmissionBannerState =
  | { kind: "idle" }
  | { kind: "success"; projectRef: string; projectId: string; message: string }
  | { kind: "blocked"; message: string; actionHref?: string; actionLabel?: string }
  | { kind: "error"; message: string };

export function SubmissionStatusBanner({ state }: { state: SubmissionBannerState }) {
  if (state.kind === "idle") {
    return null;
  }

  if (state.kind === "success") {
    return (
      <div
        role="status"
        className="rounded-2xl border border-brand-teal/40 bg-brand-unlocked p-5 text-brand-primary"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-teal" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-heading text-base font-bold">
              Submitted for Admin Moderation ({state.projectRef})
            </p>
            <p className="text-sm text-brand-secondary">{state.message}</p>
            <div className="pt-2">
              <Button asChild size="sm" variant="teal" className="rounded-full">
                <Link href="/client/dashboard">View in Client Dashboard</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (state.kind === "blocked") {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950"
      >
        <div className="flex items-start gap-3">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <div className="space-y-1.5">
            <p className="font-heading text-sm font-bold">
              Submission Blocked — Prerequisite or Backend Contract Required
            </p>
            <p className="text-sm">{state.message}</p>
            {state.actionHref && state.actionLabel ? (
              <div className="pt-1">
                <Button asChild size="sm" variant="outline" className="rounded-full glass-panel-3d">
                  <Link href={state.actionHref}>{state.actionLabel}</Link>
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="rounded-2xl border border-destructive/40 bg-red-50 p-5 text-destructive"
    >
      <div className="flex items-start gap-3">
        {state.message.toLowerCase().includes("scan") ? (
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        ) : (
          <XCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        )}
        <div>
          <p className="font-heading text-sm font-bold">Submission Failed</p>
          <p className="mt-1 text-sm">{state.message}</p>
        </div>
      </div>
    </div>
  );
}
